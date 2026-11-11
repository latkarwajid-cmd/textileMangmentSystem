import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Edit2, Package, Plus, Trash2, Save } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import { Modal } from '../components/Modal';
import { IssueYarnPickerModal } from '../components/IssueYarnPickerModal';
import { CalculatorInput } from '../components/CalculatorInput';
import { getYarnInwardOrigin, sortIssueStockRows } from '../utils/sizingYarnReturn';

const today = () => new Date().toISOString().slice(0, 10);
const normalize = value => String(value || '').trim().replace(/\s+/g, ' ').toLowerCase();
const nextGatepassNumber = records => {
  const highest = records.reduce((max, record) => {
    const match = String(record.internalGatepassNo || '').match(/(\d+)$/);
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);
  return `GP-${String(highest + 1).padStart(3, '0')}`;
};
const blank = () => ({ challanNo: `WFT-${Date.now()}`, firmName: '', weaverPartyName: '', internalGatepassNo: '', partyGatepassNo: '', dispatchDate: today(), beamAllocatedMeters: '', pick: '', reedSpace: '', crimp: '', previousSetNo: '', weavingUnit: '', remarks: '' });
const newWeftRequirement = () => ({ id: `weft-${Date.now()}-${Math.random()}`, repeat: '1', count: '', requiredWeft: '' });
const parseWeftRequirements = value => {
  try {
    const rows = Array.isArray(value) ? value : JSON.parse(value || '[]');
    return Array.isArray(rows) ? rows.map((row, index) => ({
      id: row.id || `weft-saved-${index}-${Math.random()}`,
      repeat: row.repeat == null ? '1' : String(row.repeat),
      count: row.count || '',
      requiredWeft: row.requiredWeft == null ? '' : String(row.requiredWeft),
    })) : [];
  } catch {
    return [];
  }
};
const getBeamWeaverName = storedAt => String(storedAt || '')
  .replace(/^\s*weaver\s*\(\s*(.*?)\s*\)\s*$/i, '$1')
  .replace(/\s*\(\s*weaver\s*\)\s*$/i, '')
  .trim();

export const WeftDispatchView = () => {
  const { addToast, parties, yarnCounts = [] } = useApp();
  const [sets, setSets] = useState([]); const [records, setRecords] = useState([]); const [beams, setBeams] = useState([]);
  const [header, setHeader] = useState(blank()); const [setId, setSetId] = useState('');
  const [stock, setStock] = useState([]); const [items, setItems] = useState([]);
  const [weftRows, setWeftRows] = useState([newWeftRequirement()]);
  const [modal, setModal] = useState(false); const [query, setQuery] = useState(''); const [sourceFilter, setSourceFilter] = useState('all'); const [loadingStock, setLoadingStock] = useState(false); const [busy, setBusy] = useState(false);
  const [formOpen, setFormOpen] = useState(false); const [editing, setEditing] = useState(null);
  const weaverParties = useMemo(() => parties.filter(party => party.status !== false && String(party.partyType || '').trim().toUpperCase() === 'WEAVER'), [parties]);
  const setWeaverParties = useMemo(() => {
    const beamWeavers = new Set(beams.map(beam => getBeamWeaverName(beam.storedAt).toLowerCase()).filter(Boolean));
    return weaverParties.filter(party => beamWeavers.has(String(party.partyName || '').trim().toLowerCase()));
  }, [beams, weaverParties]);
  useEffect(() => { Promise.allSettled([api.sizingSets.getAll(), api.weftDispatches.getAll()]).then(([s,r]) => { if(s.status==='fulfilled') setSets(Array.isArray(s.value)?s.value.filter(x=>x.status!=='DELETED'):[]); if(r.status==='fulfilled') setRecords(Array.isArray(r.value)?r.value:[]); }); }, []);
  const selectedSet = sets.find(x => String(x.sizingSetId) === String(setId));
  const totalSetMeters = beams.reduce((total, beam) => total + Number(beam.meter || 0), 0);
  const allocatedSetMeters = records
    .filter(record =>
      (String(record.sizingSet?.sizingSetId || '') === String(setId) || String(record.setNo || '') === String(selectedSet?.setNo || ''))
      && record.weftDispatchId !== editing?.weftDispatchId
    )
    .reduce((total, record) => total + Number(record.beamAllocatedMeters || 0), 0);
  const availableSetMeters = Math.max(0, totalSetMeters - allocatedSetMeters);
  const weftCountOptions = useMemo(() => {
    let patternRows = [];
    try {
      const parsed = Array.isArray(selectedSet?.multipleTypeDetails)
        ? selectedSet.multipleTypeDetails
        : JSON.parse(selectedSet?.multipleTypeDetails || '[]');
      patternRows = Array.isArray(parsed) ? parsed : [];
    } catch { patternRows = []; }
    const names = [
      ...(selectedSet?.yarnLines || []).map(line => line.count?.countName || line.countName),
      selectedSet?.count?.countName,
      selectedSet?.countName,
      ...patternRows.map(row => yarnCounts.find(count => String(count.countId) === String(row.countId))?.countName),
      ...items.map(line => line.count),
      ...weftRows.map(row => row.count),
    ].map(value => String(value || '').trim()).filter(value => value && value !== '-');
    return [...new Set(names)].sort((a, b) => a.localeCompare(b));
  }, [selectedSet, yarnCounts, items, weftRows]);
  const getIssueWeftForCount = count => items
    .filter(item => String(item.count || '').trim().toLowerCase() === String(count || '').trim().toLowerCase())
    .reduce((sum, item) => sum + Number(item.grossWeight || 0), 0);
  const getRequiredWeft = row => {
    const countNumber = Number(yarnCounts.find(count =>
      String(count.countName || '').trim().toLowerCase() === String(row.count || '').trim().toLowerCase()
    )?.countNumber);
    const beamMeters = availableSetMeters;
    const reedSpace = Number(header.reedSpace);
    const pick = Number(header.pick);
    const crimp = Number(header.crimp || 0);
    if (![countNumber, beamMeters, reedSpace, pick, crimp].every(Number.isFinite)
      || countNumber <= 0 || beamMeters <= 0 || reedSpace <= 0 || pick <= 0 || crimp < 0 || crimp > 100) {
      return null;
    }
    const yarnPerMeter = (reedSpace * pick) / (1693.33 * countNumber) * 1.05;
    const requiredWeft = beamMeters * (1 - crimp / 100) * yarnPerMeter;
    return Number.isFinite(requiredWeft) && requiredWeft > 0 ? requiredWeft : null;
  };
  const getRemainingWeft = row => {
    const requiredWeft = getRequiredWeft(row);
    return requiredWeft == null ? null : requiredWeft - getIssueWeftForCount(row.count);
  };
  const editingWithoutSavedWeftInputs = Boolean(
    editing
    && !parseWeftRequirements(editing.weftRequirements).length
    && !Number(header.pick)
    && !Number(header.reedSpace)
  );
  const rowsFromCurrentItems = useMemo(() => [...new Map(items
    .map(item => String(item.count || '').trim())
    .filter(count => count && normalize(count) !== 'unknown')
    .map(count => [normalize(count), count]))
    .values()]
    .map(count => ({ id: `weft-existing-${normalize(count)}`, repeat: '1', count, requiredWeft: '' })), [items]);
  const displayedWeftRows = editing
    && !weftRows.some(row => String(row.count || '').trim())
    && rowsFromCurrentItems.length
    ? rowsFromCurrentItems
    : weftRows;
  const updateWeftRow = (id, field, value) => setWeftRows(rows => rows.map(row => row.id === id ? { ...row, [field]: value } : row));
  const addWeftRow = () => setWeftRows(rows => [...rows, newWeftRequirement()]);
  const removeWeftRow = id => setWeftRows(rows => rows.length <= 1 ? [newWeftRequirement()] : rows.filter(row => row.id !== id));
  useEffect(() => {
    let active = true;
    if (!setId) {
      setBeams([]);
      return () => { active = false; };
    }
    api.beamInward.getBySizingSet(setId)
      .then(rows => {
        if (active) setBeams(Array.isArray(rows) ? rows.filter(beam =>
          !beam.archived && String(beam.status || '').toUpperCase() !== 'DELETED'
        ) : []);
      })
      .catch(error => {
        if (active) addToast(error.message || 'Could not load beams for this sizing set', 'error');
      });
    return () => { active = false; };
  }, [setId, addToast]);

  const selectedSetFirmName = selectedSet?.order?.supplier?.partyName || selectedSet?.orderFirmName || '';
  useEffect(() => {
    setHeader(previous => ({ ...previous, firmName: selectedSetFirmName }));
  }, [selectedSetFirmName]);
  const openNew = () => { setEditing(null); setHeader({ ...blank(), internalGatepassNo: nextGatepassNumber(records) }); setSetId(''); setItems([]); setWeftRows([newWeftRequirement()]); setFormOpen(true); };
  const openEdit = record => {
    setEditing(record);
    setSetId(String(record.sizingSet?.sizingSetId || sets.find(s => s.setNo === record.setNo)?.sizingSetId || ''));
    setHeader({challanNo:record.challanNo||'',firmName:record.firmName||'',weaverPartyName:record.weaverPartyName||'',internalGatepassNo:record.internalGatepassNo||'',partyGatepassNo:record.partyGatepassNo||'',dispatchDate:record.dispatchDate||today(),beamAllocatedMeters:record.beamAllocatedMeters == null ? '' : String(record.beamAllocatedMeters),pick:record.pick == null ? '' : String(record.pick),reedSpace:record.reedSpace == null ? '' : String(record.reedSpace),crimp:record.crimp == null ? '' : String(record.crimp),previousSetNo:record.previousSetNo||'',weavingUnit:record.weavingUnit||'',remarks:record.remarks||''});
    const savedLines = record.lines || [];
    setItems(savedLines.map(line=>({sourceType:line.sourceType,sourceId:line.sourceId,serial:line.serialLabel,count:line.countName,ticket:line.ticketName,mill:line.millName,shade:line.shade,packageType:line.packageType,issuedBags:Number(line.issuedBags||0),issuedPackages:Number(line.issuedPackages||0),grossWeight:Number(line.grossWeightKg||0),calculatedWeight:Number(line.calculatedWeightKg||0),availableBags:Number(line.issuedBags||0),availableWeight:Number(line.grossWeightKg||0)})));
    const savedRequirements = parseWeftRequirements(record.weftRequirements)
      .filter(row => String(row.count || '').trim());
    const rowsFromIssuedLines = [...new Map(savedLines
      .filter(line => String(line.countName || '').trim() && normalize(line.countName) !== 'unknown')
      .map(line => [normalize(line.countName), line.countName.trim()]))
      .values()]
      .map(count => ({ ...newWeftRequirement(), count }));
    setWeftRows(savedRequirements.length ? savedRequirements : rowsFromIssuedLines.length ? rowsFromIssuedLines : [newWeftRequirement()]);
    setFormOpen(true);
  };
  const fetchStock = async () => {
    setLoadingStock(true);
    try {
      const [raw, returned, dispatchRows] = await Promise.all([
        api.yarnInward.getAll(),
        api.sizingYarnInward.getAll(),
        api.weftDispatches.getAll(),
      ]);
      const a=raw.filter(x=>Number(x.bags||0)>0).map(x=>{const origin=getYarnInwardOrigin(x);return {id:x.yarnInwardId,key:`yarn-${x.yarnInwardId}`,sourceType:'yarnIn',origin,sourceLabel:origin==='dyeing'?'Dyeing Yarn':origin==='rewinding'?'Rewinding Yarn':'Fresh Yarn',type:String(x.type||'FRESH').toUpperCase(),setNo:'-',serialLabel:x.billNo||`YI-${x.yarnInwardId}`,countName:x.count?.countName||x.count?.countNo||'-',tickitName:x.tickit?.tickitName||x.tickit?.tickitNo||'-',supplierName:x.supplier?.partyName||x.storageParty?.partyName||'-',inwardDate:x.inwardDate||'',remainingBags:Number(x.bags||0),cones:Number(x.yCone||0),weightPerBag:Number(x.weightKg||0)/Number(x.bags||1),weightKg:Number(x.weightKg||0),checked:false,issueBags:'',issueCones:'',issueWeightKg:0};});
      const b=returned.filter(x=>Number(x.bags||0)>0).map(x=>({id:x.sizingInwardId,key:`sizing-${x.sizingInwardId}`,sourceType:'sizingIn',origin:'sizing',sourceLabel:'Returned Yarn',type:'RETURNED',setNo:x.sizingSet?.setNo||'-',serialLabel:`SIn ${x.sizingInwardId}`,countName:x.count?.countName||x.count?.countNo||'-',tickitName:x.tickit?.tickitName||x.tickit?.tickitNo||'-',supplierName:x.party?.partyName||x.sizingUnit?.sizingName||'-',inwardDate:x.inwardDate||'',remainingBags:Number(x.bags||0),cones:0,weightPerBag:Number(x.weightKg||0)/Number(x.bags||1),weightKg:Number(x.weightKg||0),checked:false,issueBags:'',issueCones:'0',issueWeightKg:0}));
      const dispatches = Array.isArray(dispatchRows) ? dispatchRows : [];
      const sourceDispatches = header.previousSetNo ? dispatches.filter(dispatch =>
        normalize(dispatch.setNo) === normalize(header.previousSetNo)
        && dispatch.weftDispatchId !== editing?.weftDispatchId
      ) : [];
      const weavingRows = sourceDispatches.flatMap(dispatch => {
        let requirements = [];
        try {
          requirements = Array.isArray(dispatch.weftRequirements)
            ? dispatch.weftRequirements
            : JSON.parse(dispatch.weftRequirements || '[]');
        } catch {
          requirements = [];
        }
        if (!Array.isArray(requirements)) return [];
        const byCount = new Map();
        requirements.forEach(requirement => {
          const count = String(requirement.count || '').trim();
          const requiredKg = Number(requirement.requiredWeft);
          if (!count || !Number.isFinite(requiredKg)) return;
          const key = normalize(count);
          const current = byCount.get(key) || { count, requiredKg: 0 };
          current.requiredKg += requiredKg;
          byCount.set(key, current);
        });
        (dispatch.lines || []).forEach(line => {
          const count = String(line.countName || '').trim();
          const key = normalize(count);
          if (!count || byCount.has(key)) return;
          const countNumber = Number(yarnCounts.find(item => normalize(item.countName) === key)?.countNumber);
          const reedSpace = Number(dispatch.reedSpace);
          const pick = Number(dispatch.pick);
          const beamMeters = Number(dispatch.beamAllocatedMeters);
          const crimp = Number(dispatch.crimp || 0);
          if (![countNumber, reedSpace, pick, beamMeters, crimp].every(Number.isFinite)
            || countNumber <= 0 || reedSpace <= 0 || pick <= 0 || beamMeters <= 0 || crimp < 0 || crimp > 100) return;
          const requiredKg = (reedSpace * pick) / (1693.33 * countNumber)
            * 1.05 * beamMeters * (1 - crimp / 100);
          if (Number.isFinite(requiredKg)) byCount.set(key, { count, requiredKg });
        });
        const usedRemainderByCount = new Map();
        dispatches.filter(consumer => consumer.weftDispatchId !== editing?.weftDispatchId)
          .forEach(consumer => (consumer.lines || []).forEach(line => {
          if (String(line.sourceType || '').toUpperCase() !== 'WEAVING_REMAINDER'
            || String(line.sourceId) !== String(dispatch.weftDispatchId)) return;
          const key = normalize(line.countName);
          usedRemainderByCount.set(key, (usedRemainderByCount.get(key) || 0) + Number(line.grossWeightKg || 0));
          }));
        return [...byCount.entries()].flatMap(([key, row]) => {
          const issuedKg = (dispatch.lines || [])
            .filter(line => normalize(line.countName) === key)
            .reduce((sum, line) => sum + Number(line.grossWeightKg || 0), 0);
          const remainingKg = Math.max(0, row.requiredKg - issuedKg - (usedRemainderByCount.get(key) || 0));
          if (remainingKg <= 0) return [];
          return [{
            id: dispatch.weftDispatchId,
            key: `weaving-remainder-${dispatch.weftDispatchId}-${key}`,
            sourceType: 'weavingRemainder',
            sourceLabel: 'Yarn Remaining from Weaving',
            type: 'RETURNED',
            setNo: dispatch.setNo || '-',
            serialLabel: dispatch.internalGatepassNo || `Dispatch ${dispatch.weftDispatchId}`,
            countName: row.count,
            tickitName: '-',
            supplierName: 'Yarn Remaining from Weaving',
            inwardDate: dispatch.dispatchDate || '',
            remainingBags: remainingKg,
            cones: 0,
            weightPerBag: 1,
            weightKg: remainingKg,
            checked: false,
            issueBags: '',
            issueCones: '0',
            issueWeightKg: 0,
          }];
        });
      });
      setStock(sortIssueStockRows([...a,...b,...weavingRows]));setQuery('');setSourceFilter('all');setModal(true);
    } catch(e){addToast(e.message||'Unable to load yarn stock','error');} finally{setLoadingStock(false);}
  };
  const filtered=stock.filter(x=>(sourceFilter==='all'||x.sourceType===sourceFilter)&&`${x.serialLabel} ${x.setNo} ${x.countName} ${x.tickitName} ${x.supplierName} ${x.inwardDate}`.toLowerCase().includes(query.toLowerCase()));
  const toggle=(key,checked)=>setStock(rows=>rows.map(x=>x.key!==key?x:{...x,checked,issueBags:checked?String(x.remainingBags):'',issueCones:checked?String(x.cones):'',issueWeightKg:checked?x.weightKg:0}));
  const changeBags=(key,value)=>setStock(rows=>rows.map(x=>{if(x.key!==key)return x;if(value==='')return {...x,issueBags:'',issueWeightKg:0};const n=Math.max(0,Math.min(Number(value)||0,x.remainingBags));return {...x,issueBags:String(n),issueWeightKg:n*x.weightPerBag};}));
  const changeCones=(key,value)=>setStock(rows=>rows.map(x=>x.key!==key?x:{...x,issueCones:value===''?'':String(Math.max(0,Math.min(Number(value)||0,x.cones)))}));
  const confirmRows=()=>{const chosen=stock.filter(x=>x.checked);if(!chosen.length){addToast('Select at least one yarn lot','warning');return;}if(chosen.some(x=>x.sourceType==='weavingRemainder'?!(Number(x.issueWeightKg)>0&&Number(x.issueWeightKg)<=x.weightKg):!(Number(x.issueBags)>0&&Number(x.issueBags)<=x.remainingBags&&Number(x.issueCones)>=0&&Number(x.issueCones)<=x.cones))){addToast('Enter quantities within the available yarn stock','error');return;}setItems(current=>[...current.filter(line=>line.sourceType!=='WEAVING_REMAINDER'),...chosen.map(x=>x.sourceType==='weavingRemainder'?({sourceType:'WEAVING_REMAINDER',sourceId:x.id,serial:x.serialLabel,count:x.countName,ticket:'-',mill:'Yarn Remaining from Weaving',shade:'Grey/Cotton',packageType:'Kg',issuedBags:0,issuedPackages:0,grossWeight:Number(x.issueWeightKg),calculatedWeight:Number(x.issueWeightKg),availableBags:0,availableWeight:x.weightKg}):({sourceType:x.sourceType==='yarnIn'?'RAW':'SIZING_RETURN',sourceId:x.id,serial:x.serialLabel,count:x.countName,ticket:x.tickitName,mill:x.supplierName,shade:'Grey/Cotton',packageType:'Cones',issuedBags:Number(x.issueBags),issuedPackages:Number(x.issueCones||0),grossWeight:Number(x.issueWeightKg||0),calculatedWeight:Number(x.issueWeightKg||0),availableBags:x.remainingBags,availableWeight:x.weightKg}))]);setModal(false);};
  const totals = useMemo(()=>items.reduce((a,x)=>({bags:a.bags+x.issuedBags,weight:a.weight+x.grossWeight}),{bags:0,weight:0}),[items]);
  const submit = async e => {
    e.preventDefault();
    const firmName = selectedSetFirmName || header.firmName;
    if (!selectedSet) { addToast('Select a Set No', 'error'); return; }
    if (!firmName.trim()) { addToast('The selected sizing set has no firm name', 'error'); return; }
    if (!setWeaverParties.some(party => party.partyName === header.weavingUnit)) {
      addToast('Select a weaving unit assigned to a beam in this sizing set', 'error');
      return;
    }
    if (availableSetMeters <= 0) { addToast('No beam meters remain available in this sizing set', 'error'); return; }
    if (!items.some(x => Number(x.grossWeight) > 0)) { addToast('At least one yarn row with weight greater than zero is required', 'error'); return; }
    if (items.some(x => !Number.isFinite(Number(x.grossWeight)) || Number(x.grossWeight) <= 0)) { addToast('Every selected yarn row must have weight greater than zero', 'error'); return; }
    const hasSavedWeftRequirements = parseWeftRequirements(editing?.weftRequirements).length > 0;
    const legacyDispatchWithoutWeftInputs = Boolean(
      editing && !hasSavedWeftRequirements && !Number(header.pick) && !Number(header.reedSpace)
    );
    const enteredWeftRows = legacyDispatchWithoutWeftInputs
      ? []
      : displayedWeftRows.filter(row => row.count || row.requiredWeft !== '');
    if (enteredWeftRows.length && (Number(header.pick) <= 0 || Number(header.reedSpace) <= 0)) {
      addToast('Enter positive Pick and Reed Space to calculate required weft', 'error');
      return;
    }
    if (enteredWeftRows.length && (Number(header.crimp || 0) < 0 || Number(header.crimp || 0) > 100)) {
      addToast('Crimp must be between 0 and 100 percent', 'error');
      return;
    }
    if (enteredWeftRows.some(row => !row.count || !Number.isInteger(Number(row.repeat)) || Number(row.repeat) <= 0 || !(getRequiredWeft(row) > 0))) {
      addToast('Each Weft Requirement row needs a valid count, a positive repeat, and valid calculation inputs', 'error');
      return;
    }
    setBusy(true);
    try {
      const payload = {
        ...header,
        beamSerialNo: null,
        beamAllocatedMeters: Number(availableSetMeters.toFixed(3)),
        pick: header.pick === '' ? null : Number(header.pick),
        reedSpace: header.reedSpace === '' ? null : Number(header.reedSpace),
        crimp: header.crimp === '' ? null : Number(header.crimp),
        weftRequirements: legacyDispatchWithoutWeftInputs ? null : JSON.stringify(enteredWeftRows.map(row => ({
          repeat: Number(row.repeat),
          count: row.count,
          requiredWeft: Number(getRequiredWeft(row).toFixed(3)),
          issueWeft: getIssueWeftForCount(row.count),
          remainingWeft: Number(getRemainingWeft(row).toFixed(3)),
        }))),
        firmName,
        sizingSetId: selectedSet.sizingSetId,
        setNo: selectedSet.setNo,
        quality: selectedSet.quality || '',
        weaverPartyName: selectedSet.order?.party?.partyName || selectedSet.party?.partyName || '',
        lines: items.map(x => ({ ...x })),
      };
      if (editing) await api.weftDispatches.update(editing.weftDispatchId, payload);
      else await api.weftDispatches.create(payload);
      addToast(editing ? 'Weft dispatch updated and stock adjusted' : 'Weft dispatch challan saved and stock updated', 'success');
      setFormOpen(false);
      setEditing(null);
      const r = await api.weftDispatches.getAll();
      setRecords(Array.isArray(r) ? r : []);
    } catch (err) {
      addToast(err.message || 'Failed to save weft dispatch', 'error');
    } finally {
      setBusy(false);
    }
  };
  const remove = async record => { if(!window.confirm(`Delete dispatch ${record.challanNo}? Issued stock will be restored.`))return; try{await api.weftDispatches.delete(record.weftDispatchId);addToast('Dispatch deleted and stock restored','success');const r=await api.weftDispatches.getAll();setRecords(Array.isArray(r)?r:[]);}catch(e){addToast(e.message||'Failed to delete dispatch','error');} };
  const markCompleted = async record => { try { await api.weftDispatches.setStatus(record.weftDispatchId,'COMPLETED'); const r=await api.weftDispatches.getAll();setRecords(Array.isArray(r)?r:[]);addToast('Dispatch marked completed','success'); } catch(e) { addToast(e.message||'Could not update dispatch status','error'); } };
  const selectPreviousSet = value => {
    setHeader(previous=>({...previous,previousSetNo:value}));
    setItems(current=>current.filter(line=>line.sourceType!=='TRANSFER'&&line.sourceType!=='WEAVING_REMAINDER'));
  };
  return <div className="content-area"><div className="section-card"><div className="section-card-header"><div className="section-card-title"><Package size={20} color="var(--primary-blue)"/><div><h3 style={{margin:0}}>Yarn Issue to Weaving</h3><span style={{fontSize:'.8rem',color:'var(--text-muted)'}}>Each dispatch allocates the remaining beam meters in the selected set.</span></div></div><button type="button" className="btn btn-primary" onClick={openNew}><Plus size={16}/> New Weaving</button></div>
    <div className="table-responsive" style={{marginTop:20}}><table className="data-table"><thead><tr><th>Set No</th><th>Party / Customer</th><th>Weaving Unit</th><th>Beam Scope</th><th>Beam Meters Given</th><th>Dispatch Date</th><th>Internal Gatepass</th><th>Total Bags</th><th>Total Weight</th><th>Status</th><th>Actions</th></tr></thead><tbody>{records.length ? records.map(x=><tr key={x.weftDispatchId}><td>{x.setNo||'-'}</td><td>{x.weaverPartyName||'-'}</td><td>{x.weavingUnit||'-'}</td><td>{x.beamSerialNo ? `Beam ${x.beamSerialNo}` : 'All beams'}</td><td>{Number(x.beamAllocatedMeters)>0 ? `${Number(x.beamAllocatedMeters).toFixed(3)} m` : <span style={{color:'var(--color-danger)'}}>Not assigned</span>}</td><td>{x.dispatchDate||'-'}</td><td>{x.internalGatepassNo||'-'}</td><td>{(x.lines||[]).reduce((sum,line)=>sum+Number(line.issuedBags||0),0).toFixed(3)}</td><td>{Number(x.totalWeightKg||0).toFixed(3)} kg</td><td><span className={`badge ${String(x.status||'ISSUED').toUpperCase()==='COMPLETED'?'badge-success':'badge-warning'}`}>{String(x.status||'ISSUED').toUpperCase()}</span></td><td><div style={{display:'flex',gap:6}}>{String(x.status||'').toUpperCase()!=='COMPLETED'&&<button type="button" className="btn-icon" title="Mark completed" onClick={()=>markCompleted(x)}><CheckCircle2 size={15}/></button>}<button type="button" className="btn-icon" title="Edit dispatch" onClick={()=>openEdit(x)}><Edit2 size={15}/></button><button type="button" className="btn-icon" title="Delete dispatch" style={{color:'var(--color-danger)'}} onClick={()=>remove(x)}><Trash2 size={15}/></button></div></td></tr>) : <tr><td colSpan="11" style={{textAlign:'center',padding:28,color:'var(--text-muted)'}}>No weft dispatches found.</td></tr>}</tbody></table></div></div>
    <Modal isOpen={formOpen} onClose={()=>setFormOpen(false)} title={editing?'Edit Weaving Dispatch':'New Weaving'} size="lg"><form onSubmit={submit}><div className="form-grid-4">
      <div className="form-group"><label>Set No *</label><select className="form-control" value={setId} onChange={e=>{setSetId(e.target.value);setBeams([]);setHeader(previous=>({...previous,weavingUnit:'',beamAllocatedMeters:''}));setItems([]);setWeftRows([newWeftRequirement()]);}} required><option value="">Select Set No</option>{sets.map(s=><option key={s.sizingSetId} value={s.sizingSetId}>{s.setNo}</option>)}</select></div>
      <div className="form-group"><label>Firm Name *</label><input className="form-control" value={selectedSetFirmName || header.firmName} readOnly placeholder="Auto-filled from sizing set" required/></div>
      <div className="form-group"><label>Quality Specification</label><input className="form-control" readOnly value={selectedSet?.quality||''}/></div>
      <div className="form-group"><label>Party / Customer</label><input className="form-control" readOnly value={selectedSet?.order?.party?.partyName||selectedSet?.party?.partyName||editing?.weaverPartyName||''}/></div>
      <div className="form-group"><label>Weaving Unit *</label><select className="form-control" value={header.weavingUnit||''} onChange={e=>setHeader({...header,weavingUnit:e.target.value})} required><option value="">Select weaving unit</option>{setWeaverParties.map(party=><option key={party.partyId} value={party.partyName}>{party.partyName}</option>)}</select></div>
      <div className="form-group"><label>Internal Gatepass No *</label><input className="form-control" required value={header.internalGatepassNo} onChange={e=>setHeader({...header,internalGatepassNo:e.target.value})}/></div>
      <div className="form-group"><label>Dispatch Date *</label><input type="date" className="form-control" required value={header.dispatchDate} onChange={e=>setHeader({...header,dispatchDate:e.target.value})}/></div>
      <div className="form-group"><label>Total Beam Meters Given to Weaver *</label><input type="number" className="form-control" min="0" step="0.001" required value={setId && beams.length ? availableSetMeters.toFixed(3) : ''} readOnly/><small>Total available across {beams.length} beam{beams.length === 1 ? '' : 's'} in this set.</small></div>
      <div className="form-group"><label>Transfer From Previous Set No</label><select className="form-control" value={header.previousSetNo} onChange={e=>selectPreviousSet(e.target.value)}><option value="">None</option>{sets.filter(s=>s.sizingSetId!==selectedSet?.sizingSetId).map(s=><option key={s.sizingSetId} value={s.setNo}>{s.setNo}</option>)}</select></div>
      <div className="form-group" style={{gridColumn:'span 3'}}><label>Remarks</label><input className="form-control" value={header.remarks} onChange={e=>setHeader({...header,remarks:e.target.value})}/></div>
    </div>
    <div className="form-grid-4" style={{marginTop:12}}>
      <div className="form-group"><label>Pick</label><input type="number" min="0" step="0.001" className="form-control" value={header.pick} onChange={e=>setHeader({...header,pick:e.target.value})}/></div>
      <div className="form-group"><label>Reed Space</label><input type="number" min="0" step="0.001" className="form-control" value={header.reedSpace} onChange={e=>setHeader({...header,reedSpace:e.target.value})}/></div>
      <div className="form-group"><label>Crimp (%)</label><input type="number" min="0" step="0.001" className="form-control" value={header.crimp} onChange={e=>setHeader({...header,crimp:e.target.value})}/></div>
    </div>
    <div className="section-card" style={{marginTop:18}}>
      <div className="section-card-header" style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12}}>
        <div><h4 style={{margin:0}}>Weft Requirement</h4><small style={{color:'var(--text-muted)'}}>Issue Weft is totaled from the selected yarn lots for each count.</small></div>
        <button type="button" className="btn btn-secondary" onClick={addWeftRow}><Plus size={15}/> Add Weft Row</button>
      </div>
      {editingWithoutSavedWeftInputs && <div style={{padding:'8px 14px',color:'var(--text-muted)',fontSize:'.85rem'}}>This older dispatch has no saved weft calculation inputs. Counts and issue weights are restored from its yarn rows; enter Pick and Reed Space to calculate required weft.</div>}
      <div className="table-responsive">
        <table className="data-table">
          <thead><tr><th>Repeat</th><th>Count</th><th>Required Weft (Kg)</th><th>Issue Weft (Kg)</th><th>Remain Weft (Kg)</th><th>Action</th></tr></thead>
          <tbody>{displayedWeftRows.map(row => {
            const issueWeft = getIssueWeftForCount(row.count);
            const requiredWeft = getRequiredWeft(row);
            const remainingWeft = getRemainingWeft(row);
            const availableCounts = [...new Set([
              ...(row.count ? [row.count] : []),
              ...weftCountOptions.filter(count => !weftRows.some(other => other.id !== row.id && other.count === count)),
            ])];
            return <tr key={row.id}>
              <td><input type="number" min="1" step="1" className="form-control" value={row.repeat} onChange={e=>updateWeftRow(row.id,'repeat',e.target.value)}/></td>
              <td><select className="form-control" value={row.count} onChange={e=>updateWeftRow(row.id,'count',e.target.value)}><option value="">Select Count</option>{availableCounts.map(count=><option key={count} value={count}>{count}</option>)}</select></td>
              <td><input type="number" min="0" step="0.001" className="form-control" placeholder="Calculated from count and beam details" value={requiredWeft == null ? '' : requiredWeft.toFixed(3)} readOnly/></td>
              <td><input className="form-control" value={issueWeft.toFixed(3)} readOnly/></td>
              <td><input className="form-control" value={remainingWeft == null ? '' : remainingWeft.toFixed(3)} readOnly style={{color:remainingWeft<0?'var(--color-danger)':undefined}}/></td>
              <td><button type="button" className="btn-icon" title="Remove row" onClick={()=>removeWeftRow(row.id)}><Trash2 size={15}/></button></td>
            </tr>;
          })}</tbody>
        </table>
      </div>
    </div>
    <div className="section-card" style={{marginTop:20}}><div className="section-card-header"><h4 style={{margin:0}}>Selected Weft Yarn</h4><button type="button" className="btn btn-secondary" onClick={fetchStock}><Plus size={15}/> Issue Yarn</button></div><div className="table-responsive weft-yarn-grid-wrap"><table className="data-table weft-yarn-grid"><colgroup><col style={{width:'12%'}}/><col style={{width:'13%'}}/><col style={{width:'9%'}}/><col style={{width:'10%'}}/><col style={{width:'9%'}}/><col style={{width:'11%'}}/><col style={{width:'10%'}}/><col style={{width:'10%'}}/><col style={{width:'10%'}}/><col style={{width:'6%'}}/></colgroup><thead><tr>{['Yarn Serial / Lot','Count & Ticket','Party Name','Shade / Color','Package Type','Issued Bags / Boxes','Issued Packages','Scale Weight (Kg)','Calculated Weight (Kg)',''].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{items.length?items.map((x,i)=><tr key={`${x.sourceType}-${x.sourceId}-${x.count}`}><td>{x.serial}</td><td>{x.count} / {x.ticket}</td><td>{x.mill}</td><td>{x.shade}</td><td>{x.sourceType==='WEAVING_REMAINDER'?'Kg':<select className="form-control" value={x.packageType} onChange={e=>setItems(v=>v.map((z,j)=>j===i?{...z,packageType:e.target.value}:z))}><option>Cones</option><option>PIRN</option><option>Cheese</option></select>}</td><td>{x.sourceType==='WEAVING_REMAINDER'?'—':<><CalculatorInput min="0" max={x.availableBags} step=".001" className="form-control" value={x.issuedBags} onChange={value=>setItems(v=>v.map((z,j)=>j===i?{...z,issuedBags:Number(value),calculatedWeight:x.availableBags?Number(value)*z.availableWeight/z.availableBags:0}:z))}/><small>Avail {x.availableBags}</small></>}</td><td>{x.sourceType==='WEAVING_REMAINDER'?'—':<CalculatorInput min="0" className="form-control" value={x.issuedPackages} onChange={value=>setItems(v=>v.map((z,j)=>j===i?{...z,issuedPackages:Number(value)}:z))}/>}</td><td><CalculatorInput min="0" max={x.availableWeight} step=".001" className="form-control" value={x.grossWeight} onChange={value=>setItems(v=>v.map((z,j)=>j===i?{...z,grossWeight:Number(value),calculatedWeight:Number(value)}:z))}/><small>{x.sourceType==='WEAVING_REMAINDER'?`Available ${Number(x.availableWeight||0).toFixed(3)} Kg`:''}</small></td><td>{Number(x.calculatedWeight||0).toFixed(3)}</td><td><button type="button" className="btn-icon" onClick={()=>setItems(v=>v.filter((_,j)=>j!==i))}><Trash2 size={15}/></button></td></tr>):<tr><td colSpan="10" style={{textAlign:'center',padding:24}}>Select warehouse yarn lots to begin dispatch.</td></tr>}</tbody></table></div><div style={{padding:14,textAlign:'right',fontWeight:700}}>Total Bags: {totals.bags.toFixed(3)} &nbsp; | &nbsp; Total Issued Weight: {totals.weight.toFixed(3)} Kg</div></div>
    <div style={{display:'flex',justifyContent:'flex-end',gap:8,marginTop:16}}><button type="button" className="btn btn-secondary" onClick={()=>setFormOpen(false)}>Close</button><button className="btn btn-primary" disabled={busy}><Save size={16}/>{busy?'Saving...':editing?'Update Weft Dispatch':'Save Weft Dispatch'}</button></div></form></Modal>
  <IssueYarnPickerModal isOpen={modal} onClose={()=>setModal(false)} rows={filtered} loading={loadingStock} search={query} onSearchChange={setQuery} sourceFilter={sourceFilter} onSourceFilterChange={setSourceFilter} onToggle={toggle} onBagsChange={changeBags} onConesChange={changeCones} onDone={confirmRows} showSetNo weavingSetNo={header.previousSetNo} />
  </div>;
};
export default WeftDispatchView;
