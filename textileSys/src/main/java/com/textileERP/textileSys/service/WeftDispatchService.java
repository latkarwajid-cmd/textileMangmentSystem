package com.textileERP.textileSys.service;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.textileERP.textileSys.dto.WeftDispatchDto;
import com.textileERP.textileSys.model.*;
import com.textileERP.textileSys.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.math.RoundingMode;
import java.util.*;

@Service public class WeftDispatchService {
 private final WeftDispatchRepository repo; private final SizingSetRepository sets; private final BeamInwardRepository beams; private final YarnInwardService raw; private final SizingYarnInwardService returned;
 private static final ObjectMapper OBJECT_MAPPER=new ObjectMapper();
 private final YarnCountRepository yarnCounts;
 public WeftDispatchService(WeftDispatchRepository repo,SizingSetRepository sets,BeamInwardRepository beams,YarnInwardService raw,SizingYarnInwardService returned,YarnCountRepository yarnCounts){this.repo=repo;this.sets=sets;this.beams=beams;this.raw=raw;this.returned=returned;this.yarnCounts=yarnCounts;}
 public List<WeftDispatch> getAll(){return repo.findAll();}
 public WeftDispatch setStatus(Long id,String status){WeftDispatch e=repo.findById(id).orElseThrow(()->new IllegalArgumentException("Dispatch not found"));String value=status==null?"":status.trim().toUpperCase(Locale.ROOT);if(!List.of("ISSUED","COMPLETED").contains(value))throw new IllegalArgumentException("Status must be ISSUED or COMPLETED");e.setStatus(value);return repo.save(e);}
 @Transactional public WeftDispatch update(Long id,WeftDispatchDto d){
  if(d==null)throw new IllegalArgumentException("Dispatch details are required");
  WeftDispatch old=repo.findById(id).orElseThrow(()->new IllegalArgumentException("Dispatch not found"));
  if(d.pick==null)d.pick=old.getPick();
  if(d.reedSpace==null)d.reedSpace=old.getReedSpace();
  if(d.crimp==null)d.crimp=old.getCrimp();
  if(d.weftRequirements==null)d.weftRequirements=old.getWeftRequirements();
  if(d.internalGatepassNo!=null && repo.existsByInternalGatepassNoIgnoreCase(d.internalGatepassNo.trim()) && !old.getInternalGatepassNo().equalsIgnoreCase(d.internalGatepassNo.trim())) throw new IllegalArgumentException("Internal gatepass number already exists");
  for(WeftDispatchLine l:old.getLines()){
   if("RAW".equals(l.getSourceType())||"WEAVING_REMAINDER_STOCK".equals(l.getSourceType()))raw.restoreIssuedYarn(l.getSourceId(),l.getIssuedBags(),l.getIssuedPackages(),l.getGrossWeightKg());
   else if("SIZING_RETURN".equals(l.getSourceType()))returned.restoreIssuedYarn(l.getSourceId(),l.getIssuedBags(),l.getGrossWeightKg());
  }
  repo.delete(old); repo.flush(); return create(d);
 }
 @Transactional public WeftDispatch create(WeftDispatchDto d){
  if(d==null||d.sizingSetId==null||d.challanNo==null||d.challanNo.isBlank()||d.internalGatepassNo==null||d.internalGatepassNo.isBlank()||d.firmName==null||d.firmName.isBlank()||d.weavingUnit==null||d.weavingUnit.isBlank()||d.beamAllocatedMeters==null||d.beamAllocatedMeters.signum()<=0||d.lines==null||d.lines.isEmpty()) throw new IllegalArgumentException("Set No, challan number, firm name, weaving unit, allocated meters, internal gatepass and at least one stock line are required");
  if(repo.existsByInternalGatepassNoIgnoreCase(d.internalGatepassNo.trim())) throw new IllegalArgumentException("Internal gatepass number already exists");
  if(repo.existsByChallanNoIgnoreCase(d.challanNo.trim())) throw new IllegalArgumentException("Challan number already exists");
  SizingSet set=sets.findById(d.sizingSetId).orElseThrow(()->new IllegalArgumentException("Set not found"));
  List<BeamInward> setBeams=beams.findBySizingSetSizingSetId(set.getSizingSetId()).stream()
    .filter(candidate->!Boolean.TRUE.equals(candidate.getArchived())&&!"DELETED".equalsIgnoreCase(candidate.getStatus()))
    .toList();
  BigDecimal totalBeamMeters=setBeams.stream()
    .map(BeamInward::getMeter).filter(Objects::nonNull).reduce(BigDecimal.ZERO,BigDecimal::add);
  if(totalBeamMeters.signum()<=0) throw new IllegalArgumentException("No beam meters are available for the selected sizing set");
  List<WeftDispatch> setDispatches=repo.findBySizingSetSizingSetId(set.getSizingSetId());
  BigDecimal alreadyAllocated=setDispatches.stream()
    .map(WeftDispatch::getBeamAllocatedMeters).filter(Objects::nonNull).reduce(BigDecimal.ZERO,BigDecimal::add);
  BigDecimal availableMeters=totalBeamMeters.subtract(alreadyAllocated).max(BigDecimal.ZERO);
  if(d.beamAllocatedMeters.compareTo(availableMeters)>0)
    throw new IllegalArgumentException("Allocated meters exceed the remaining meters for this sizing set (available: "+availableMeters+")");
  String beamSerialNo=d.beamSerialNo==null||d.beamSerialNo.isBlank()?null:d.beamSerialNo.trim();
  if(beamSerialNo!=null){
   BeamInward beam=setBeams.stream()
     .filter(candidate->Objects.equals(candidate.getBeamNo(),beamSerialNo))
     .findFirst().orElseThrow(()->new IllegalArgumentException("Select a valid beam from the selected sizing set"));
   BigDecimal beamAllocated=setDispatches.stream()
     .filter(dispatch->beamSerialNo.equals(dispatch.getBeamSerialNo()))
     .map(WeftDispatch::getBeamAllocatedMeters).filter(Objects::nonNull).reduce(BigDecimal.ZERO,BigDecimal::add);
   if(beam.getMeter()==null||beamAllocated.add(d.beamAllocatedMeters).compareTo(beam.getMeter())>0)
    throw new IllegalArgumentException("Allocated meters exceed the remaining meters on beam "+beam.getBeamNo()+" (available: "+beam.getMeter().subtract(beamAllocated)+")");
  }
    WeftDispatch e=new WeftDispatch(); e.setSizingSet(set); e.setSetNo(set.getSetNo()); e.setInternalGatepassNo(d.internalGatepassNo.trim()); e.setPartyGatepassNo(d.partyGatepassNo); e.setDispatchDate(d.dispatchDate==null?LocalDate.now():d.dispatchDate); e.setFirmName(d.firmName); e.setQuality(d.quality); e.setWeaverPartyName(d.weaverPartyName); e.setWeavingUnit(d.weavingUnit); e.setBeamSerialNo(beamSerialNo); e.setBeamAllocatedMeters(d.beamAllocatedMeters); e.setPick(d.pick); e.setReedSpace(d.reedSpace); e.setCrimp(d.crimp); e.setWeftRequirements(d.weftRequirements); e.setPreviousSetNo(d.previousSetNo); e.setRemarks(d.remarks);
  BigDecimal total=BigDecimal.ZERO; List<WeftDispatchLine> lines=new ArrayList<>();
  for(WeftDispatchDto.Line l:d.lines){ String type=String.valueOf(l.sourceType).toUpperCase(Locale.ROOT); if(l.sourceId==null||(!"WEAVING_REMAINDER".equals(type)&&(l.issuedBags==null||l.issuedBags.signum()<=0))||l.grossWeight==null||l.grossWeight.signum()<=0) throw new IllegalArgumentException("Each yarn line requires a stock source, positive weight, and positive bags unless it is weaving remainder stock");
   if("RAW".equals(type)||"WEAVING_REMAINDER_STOCK".equals(type)) raw.issueYarn(l.sourceId,l.issuedBags,l.issuedPackages==null?BigDecimal.ZERO:l.issuedPackages,l.grossWeight);
   else if("SIZING_RETURN".equals(type)) returned.issueYarn(l.sourceId,l.issuedBags,l.grossWeight);
   else if("WEAVING_REMAINDER".equals(type)) validateAndIssueWeavingRemainder(l,d);
   else if("TRANSFER".equals(type)) {
    if(d.previousSetNo==null||d.previousSetNo.isBlank())throw new IllegalArgumentException("Select the previous Set No for carryover yarn");
    boolean sourceExists=repo.findBySetNoIgnoreCase(d.previousSetNo).stream().flatMap(dispatch->dispatch.getLines().stream()).anyMatch(source->Objects.equals(source.getWeftDispatchLineId(),l.sourceId));
    if(!sourceExists)throw new IllegalArgumentException("Carryover yarn must come from a dispatch for the selected previous Set No");
    boolean alreadyTransferred=repo.findAll().stream().flatMap(dispatch->dispatch.getLines().stream()).anyMatch(existing->"TRANSFER".equals(existing.getSourceType())&&Objects.equals(existing.getSourceId(),l.sourceId));
    if(alreadyTransferred)throw new IllegalArgumentException("This yarn line has already been transferred from its previous Set");
   }
   else throw new IllegalArgumentException("Unsupported stock source: "+type);
   WeftDispatchLine x=new WeftDispatchLine(); x.setDispatch(e); x.setSourceType(type); x.setSourceId(l.sourceId); x.setSerialLabel(l.serial); x.setCountName(l.count); x.setTicketName(l.ticket); x.setMillName(l.mill); x.setShade(l.shade); x.setPackageType(l.packageType); x.setIssuedBags(l.issuedBags==null?BigDecimal.ZERO:l.issuedBags); x.setIssuedPackages(l.issuedPackages==null?BigDecimal.ZERO:l.issuedPackages); x.setGrossWeightKg(l.grossWeight); x.setCalculatedWeightKg(l.calculatedWeight); lines.add(x); total=total.add(l.grossWeight);
  }
  e.setChallanNo(d.challanNo.trim()); e.setTotalWeightKg(total); e.setLines(lines); return repo.save(e);
 }
 private void validateAndIssueWeavingRemainder(WeftDispatchDto.Line line,WeftDispatchDto request){
  if(request.previousSetNo==null||request.previousSetNo.isBlank())throw new IllegalArgumentException("Select the previous Set No for weaving remainder yarn");
  WeftDispatch source=repo.findById(line.sourceId).orElseThrow(()->new IllegalArgumentException("Source weaving dispatch was not found"));
  if(source.getSetNo()==null||!source.getSetNo().trim().equalsIgnoreCase(request.previousSetNo.trim()))
   throw new IllegalArgumentException("Weaving remainder must come from the selected previous Set No");
  String count=line.count==null?"":line.count.trim();
  if(count.isBlank())throw new IllegalArgumentException("Select a yarn count for weaving remainder stock");
  BigDecimal required=BigDecimal.ZERO;
  boolean countFound=false;
  try{
   JsonNode requirements=OBJECT_MAPPER.readTree(source.getWeftRequirements()==null?"[]":source.getWeftRequirements());
   if(requirements.isArray())for(JsonNode requirement:requirements){
    if(!normalizeCount(requirement.path("count").asText("")).equals(normalizeCount(count)))continue;
    JsonNode requiredValue=requirement.get("requiredWeft");
    if(requiredValue!=null&&requiredValue.isNumber()){
     required=required.add(requiredValue.decimalValue());
     countFound=true;
    }
   }
  }catch(JsonProcessingException error){
   throw new IllegalArgumentException("The source dispatch has invalid saved weft requirements",error);
  }
  if(!countFound){
   Integer countNumber=yarnCounts.findByCountNameIgnoreCase(count).map(YarnCount::getCountNumber).orElse(null);
   BigDecimal reedSpace=source.getReedSpace(),pick=source.getPick(),meters=source.getBeamAllocatedMeters();
   BigDecimal crimp=source.getCrimp()==null?BigDecimal.ZERO:source.getCrimp();
   if(countNumber==null||reedSpace==null||pick==null||meters==null||countNumber<=0||reedSpace.signum()<=0||pick.signum()<=0||meters.signum()<=0||crimp.signum()<0||crimp.compareTo(new BigDecimal("100"))>0)
    throw new IllegalArgumentException("No saved weft requirement or sufficient calculation details were found for count "+count);
   BigDecimal countValue=BigDecimal.valueOf(countNumber);
   BigDecimal crimpFactor=BigDecimal.ONE.subtract(crimp.divide(new BigDecimal("100"),12,RoundingMode.HALF_UP));
   required=reedSpace.multiply(pick).multiply(new BigDecimal("1.05")).multiply(meters).multiply(crimpFactor)
     .divide(new BigDecimal("1693.33").multiply(countValue),12,RoundingMode.HALF_UP);
   countFound=true;
  }
  BigDecimal issued=source.getLines().stream()
    .filter(existing->normalizeCount(existing.getCountName()).equals(normalizeCount(count)))
    .map(WeftDispatchLine::getGrossWeightKg).filter(Objects::nonNull).reduce(BigDecimal.ZERO,BigDecimal::add);
  BigDecimal used=repo.findAll().stream().flatMap(dispatch->dispatch.getLines().stream())
    .filter(existing->"WEAVING_REMAINDER".equalsIgnoreCase(existing.getSourceType())
      &&Objects.equals(existing.getSourceId(),source.getWeftDispatchId())
      &&normalizeCount(existing.getCountName()).equals(normalizeCount(count)))
    .map(WeftDispatchLine::getGrossWeightKg).filter(Objects::nonNull).reduce(BigDecimal.ZERO,BigDecimal::add);
  BigDecimal requested=request.lines.stream()
    .filter(candidate->"WEAVING_REMAINDER".equalsIgnoreCase(candidate.sourceType)
      &&Objects.equals(candidate.sourceId,source.getWeftDispatchId())
      &&normalizeCount(candidate.count).equals(normalizeCount(count)))
    .map(candidate->candidate.grossWeight).filter(Objects::nonNull).reduce(BigDecimal.ZERO,BigDecimal::add);
  BigDecimal available=required.subtract(issued).subtract(used).max(BigDecimal.ZERO);
  if(requested.compareTo(available)>0)
   throw new IllegalArgumentException("Only "+available+" kg of "+count+" remains from gatepass "+source.getInternalGatepassNo());
 }
 private String normalizeCount(String value){return value==null?"":value.trim().replaceAll("\\s+"," ").toLowerCase(Locale.ROOT);}
 @Transactional public void delete(Long id){WeftDispatch e=repo.findById(id).orElseThrow(()->new IllegalArgumentException("Dispatch not found"));for(WeftDispatchLine l:e.getLines()){if("RAW".equals(l.getSourceType())||"WEAVING_REMAINDER_STOCK".equals(l.getSourceType()))raw.restoreIssuedYarn(l.getSourceId(),l.getIssuedBags(),l.getIssuedPackages(),l.getGrossWeightKg());else if("SIZING_RETURN".equals(l.getSourceType()))returned.restoreIssuedYarn(l.getSourceId(),l.getIssuedBags(),l.getGrossWeightKg());} repo.delete(e);}
}
