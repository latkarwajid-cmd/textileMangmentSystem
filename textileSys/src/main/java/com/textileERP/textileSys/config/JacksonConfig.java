package com.textileERP.textileSys.config;

import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.databind.DeserializationContext;
import com.fasterxml.jackson.databind.JsonDeserializer;
import com.fasterxml.jackson.databind.JsonSerializer;
import com.fasterxml.jackson.databind.SerializerProvider;
import com.fasterxml.jackson.databind.module.SimpleModule;
import com.fasterxml.jackson.databind.ser.std.StdSerializer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.io.IOException;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;

@Configuration
public class JacksonConfig {
    private static final DateTimeFormatter DD_MM_YYYY = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final DateTimeFormatter ISO = DateTimeFormatter.ofPattern("yyyy-MM-dd");

    @Bean
    public SimpleModule localDateModule() {
        SimpleModule module = new SimpleModule("LocalDateDdMmYyyy");

        module.addSerializer(LocalDate.class, new StdSerializer<LocalDate>(LocalDate.class) {
            @Override
            public void serialize(LocalDate value, com.fasterxml.jackson.core.JsonGenerator generator,
                                  SerializerProvider provider) throws IOException {
                generator.writeString(value.format(DD_MM_YYYY));
            }
        });

        module.addDeserializer(LocalDate.class, new JsonDeserializer<LocalDate>() {
            @Override
            public LocalDate deserialize(JsonParser parser, DeserializationContext context) throws IOException {
                if (parser.isExpectedStartArrayToken()) {
                    parser.nextToken();
                    int year = parser.getIntValue();
                    parser.nextToken();
                    int month = parser.getIntValue();
                    parser.nextToken();
                    int day = parser.getIntValue();
                    parser.nextToken();
                    return LocalDate.of(year, month, day);
                }

                String text = parser.getText();
                if (text == null || text.isBlank()) return null;
                text = text.trim();
                try {
                    return LocalDate.parse(text, ISO);
                } catch (DateTimeParseException isoError) {
                    try {
                        return LocalDate.parse(text, DD_MM_YYYY);
                    } catch (DateTimeParseException dmyError) {
                        return (LocalDate) context.handleWeirdStringValue(LocalDate.class, text,
                                "Expected date in dd/MM/yyyy or yyyy-MM-dd format");
                    }
                }
            }
        });

        return module;
    }
}
