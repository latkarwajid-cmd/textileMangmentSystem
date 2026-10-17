package com.textileERP.textileSys.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.Base64;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@Service
public class GeminiTagaExtractionService {
    private static final long MAX_UPLOAD_BYTES = 20L * 1024 * 1024;
    private static final int MAX_GEMINI_ATTEMPTS = 3;
    private static final String RESPONSE_SCHEMA = """
            {
              "type": "object",
              "properties": {
                "challanNo": {"type": "string"},
                "taga": {"type": "string"},
                "meter": {"type": "string"},
                "weight": {"type": "string"},
                "weightGramPerMeter": {"type": "string"},
                "pick": {"type": "string"},
                "tagaRows": {
                  "type": "array",
                  "items": {
                    "type": "object",
                    "properties": {
                      "tagaNo": {"type": "string"},
                      "meter": {"type": "string"},
                      "weight": {"type": "string"},
                      "gram": {"type": "string"},
                      "lNo": {"type": "string"}
                    },
                    "required": ["tagaNo", "meter", "weight", "gram", "lNo"]
                  }
                }
              },
              "required": ["challanNo", "taga", "meter", "weight", "weightGramPerMeter", "pick", "tagaRows"]
            }
            """;

    private final RestClient restClient;
    private final ObjectMapper objectMapper = new ObjectMapper();
    private final String apiKey;
    private final String model;
    private final List<String> fallbackModels;

    public GeminiTagaExtractionService(
            @Value("${app.gemini.api-key:}") String apiKey,
            @Value("${app.gemini.model:gemini-3.8-flash}") String model,
            @Value("${app.gemini.fallback-models:gemini-3.8-flash}") String fallbackModels) {
        this.restClient = RestClient.create();
        this.apiKey = apiKey;
        this.model = model;
        this.fallbackModels = parseFallbackModels(fallbackModels, model);
    }

    public Map<String, Object> extract(MultipartFile file) {
        if (apiKey == null || apiKey.isBlank()) {
            throw new IllegalStateException("Gemini is not configured. Set the GEMINI_API_KEY environment variable for the backend.");
        }
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("Choose a PDF or JPEG file to extract");
        }
        if (file.getSize() > MAX_UPLOAD_BYTES) {
            throw new IllegalArgumentException("The file is too large. Maximum upload size is 20 MB.");
        }

        String mimeType = resolveMimeType(file);
        if (mimeType == null) {
            throw new IllegalArgumentException("Only PDF and JPEG files are supported");
        }

        try {
            String prompt = """
                    Read this fabric inward challan and extract only values that are clearly visible.
                    Return challanNo, total taga count (taga), total meter, total weight in kg, weight grams per meter, and pick when shown.
                    Also extract every individual detail row with tagaNo, meter, weight, gram, and lNo.
                    The document may contain many rows: include every visible row in document order, do not merge rows, summarize them, or stop after the first row.
                    Do not invent missing values. Return every extracted value as a string; use an empty string when a value is unknown or unreadable.
                    Keep identifiers exactly as printed, including leading zeroes. Do not treat a serial number as a taga number.
                    If the document contains no individual taga table, return an empty tagaRows array.
                    """;
            // Convert to plain maps/lists so the HTTP message converter sends
            // the JSON schema itself, rather than JsonNode bean properties.
            Object schema = objectMapper.readValue(RESPONSE_SCHEMA, Object.class);
            Map<String, Object> body = Map.of(
                    "contents", List.of(Map.of("parts", List.of(
                            Map.of("text", prompt),
                            Map.of("inlineData", Map.of(
                                    "mimeType", mimeType,
                                    "data", Base64.getEncoder().encodeToString(file.getBytes()))
                            )))),
                    "generationConfig", Map.of(
                            "responseMimeType", "application/json",
                            "responseSchema", schema,
                            "thinkingConfig", Map.of("thinkingLevel", "low")
                    )
            );

            String responseBody = generateContent(body);

            JsonNode response = responseBody == null ? null : objectMapper.readTree(responseBody);
            JsonNode parts = response == null ? null : response.path("candidates").path(0).path("content").path("parts");
            if (parts == null || !parts.isArray()) {
                throw new IllegalStateException("Gemini could not read this document. Try a clearer scan or photo.");
            }
            StringBuilder json = new StringBuilder();
            parts.forEach(part -> {
                if (part.hasNonNull("text")) json.append(part.get("text").asText());
            });
            if (json.length() == 0) {
                throw new IllegalStateException("Gemini returned no extracted Taga data. Try a clearer scan or photo.");
            }
            JsonNode extracted = objectMapper.readTree(json.toString());
            if (!extracted.path("tagaRows").isArray()) {
                throw new IllegalStateException("Gemini returned an invalid Taga row response. Please try again.");
            }
            return objectMapper.convertValue(extracted, new TypeReference<Map<String, Object>>() {});
        } catch (RestClientResponseException exception) {
            int status = exception.getStatusCode().value();
            if (isTemporaryGeminiFailure(status)) {
                throw new GeminiUnavailableException(status,
                        "Gemini is temporarily unavailable after retrying the configured models. "
                                + "Wait a moment, then try extracting the document again.", exception);
            }
            String responseBody = exception.getResponseBodyAsString();
            String detail = responseBody == null || responseBody.isBlank()
                    ? exception.getStatusText()
                    : responseBody.replaceAll("\\s+", " ").trim();
            if (detail != null && detail.length() > 1000) {
                detail = detail.substring(0, 1000);
            }
            throw new IllegalStateException("Gemini API request failed with HTTP "
                    + exception.getStatusCode().value() + (detail == null || detail.isBlank() ? "." : ": " + detail));
        } catch (RestClientException exception) {
            Throwable cause = exception;
            while (cause.getCause() != null) {
                cause = cause.getCause();
            }
            String detail = cause.getMessage();
            throw new IllegalStateException("Gemini API connection failed"
                    + (detail == null || detail.isBlank() ? ". Check backend network access and try again." : ": " + detail));
        } catch (IOException exception) {
            throw new IllegalArgumentException("Could not read the uploaded file", exception);
        }
    }

    private String generateContent(Map<String, Object> body) {
        RestClientResponseException lastModelFailure = null;
        for (String candidateModel : modelCandidates()) {
            for (int attempt = 1; attempt <= MAX_GEMINI_ATTEMPTS; attempt++) {
                try {
                    return restClient.post()
                            .uri("https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent", candidateModel)
                            .header("x-goog-api-key", apiKey)
                            .contentType(MediaType.APPLICATION_JSON)
                            .body(body)
                            .retrieve()
                            .body(String.class);
                } catch (RestClientResponseException exception) {
                    if (exception.getStatusCode().value() == 404) {
                        lastModelFailure = exception;
                        break;
                    }
                    if (!isTemporaryGeminiFailure(exception.getStatusCode().value())) {
                        throw exception;
                    }
                    lastModelFailure = exception;
                    if (attempt == MAX_GEMINI_ATTEMPTS) {
                        break;
                    }
                    try {
                        Thread.sleep(attempt * 1000L);
                    } catch (InterruptedException interruptedException) {
                        Thread.currentThread().interrupt();
                        throw new IllegalStateException("Gemini extraction was interrupted. Please try again.",
                                interruptedException);
                    }
                }
            }
        }
        if (lastModelFailure != null) throw lastModelFailure;
        throw new IllegalStateException("Gemini extraction did not return a response.");
    }

    private List<String> modelCandidates() {
        List<String> candidates = new ArrayList<>();
        if (model != null && !model.isBlank()) candidates.add(model.trim());
        candidates.addAll(fallbackModels);
        return List.copyOf(new LinkedHashSet<>(candidates));
    }

    private List<String> parseFallbackModels(String configuredModels, String primaryModel) {
        if (configuredModels == null || configuredModels.isBlank()) return List.of();
        String primary = primaryModel == null ? "" : primaryModel.trim();
        return java.util.Arrays.stream(configuredModels.split(","))
                .map(String::trim)
                .filter(candidate -> !candidate.isBlank() && !candidate.equals(primary))
                .distinct()
                .toList();
    }

    private boolean isTemporaryGeminiFailure(int status) {
        return status == 429 || status == 500 || status == 502 || status == 503 || status == 504;
    }

    public static class GeminiUnavailableException extends RuntimeException {
        private final int upstreamStatus;

        public GeminiUnavailableException(int upstreamStatus, String message, Throwable cause) {
            super(message, cause);
            this.upstreamStatus = upstreamStatus;
        }

        public int getUpstreamStatus() {
            return upstreamStatus;
        }
    }

    private String resolveMimeType(MultipartFile file) {
        try {
            byte[] header = file.getBytes();
            if (header.length >= 4 && header[0] == '%' && header[1] == 'P'
                    && header[2] == 'D' && header[3] == 'F') {
                return MediaType.APPLICATION_PDF_VALUE;
            }
            if (header.length >= 3 && (header[0] & 0xff) == 0xff
                    && (header[1] & 0xff) == 0xd8 && (header[2] & 0xff) == 0xff) {
                return MediaType.IMAGE_JPEG_VALUE;
            }
        } catch (IOException ignored) {
            // Fall back to the browser's MIME type and filename below.
        }

        String contentType = file.getContentType();
        if (MediaType.APPLICATION_PDF_VALUE.equalsIgnoreCase(contentType)
                || "application/x-pdf".equalsIgnoreCase(contentType)) {
            return MediaType.APPLICATION_PDF_VALUE;
        }
        if (MediaType.IMAGE_JPEG_VALUE.equalsIgnoreCase(contentType)
                || "image/jpg".equalsIgnoreCase(contentType)
                || "image/pjpeg".equalsIgnoreCase(contentType)) {
            return MediaType.IMAGE_JPEG_VALUE;
        }

        String filename = file.getOriginalFilename();
        if (filename == null) return null;
        String lowerFilename = filename.toLowerCase(Locale.ROOT);
        if (lowerFilename.endsWith(".pdf")) return MediaType.APPLICATION_PDF_VALUE;
        if (lowerFilename.endsWith(".jpg") || lowerFilename.endsWith(".jpeg")) {
            return MediaType.IMAGE_JPEG_VALUE;
        }
        return null;
    }
}
