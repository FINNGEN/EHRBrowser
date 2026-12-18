import React, { useEffect, useState, useMemo, useRef } from 'react';
import { Navigate, Routes, Route, useNavigate, useParams, useLocation } from 'react-router-dom';
import '@fortawesome/fontawesome-free/css/all.min.css';
import finngen from './img/finngen_logo.svg'
import CryptoJS from "crypto-js";
import Header from './components/header'
import Visualization from './components/visualization'
import LoadingSpinner from './components/loadingSpinner'
import { faX } from '@fortawesome/free-solid-svg-icons'
import * as d3 from "d3";
import po from './po.js';
import { HLL_COUNT } from './mergeHll.js';
import { UMAP } from 'umap-js';
import { createEhrAgent, trackApiRequests } from './agentHooks.js';
import { agentCursorApi, initAgentCursor } from './agentCursor.js';
import { parseRoot, entriesToPath } from './urlExpression.js';

function App() {
  const API_BASE_URL = process.env.REACT_APP_API_BASE_URL || 'http://127.0.0.1:8564';
  // const API_BASE_URL = 'http://127.0.0.1:8564'
  const color = {
    darkpurple: '#170540',
    mediumpurple: '#765ab6',
    purple: '#a790e2',
    lightpurple: '#e3def1',
    background: '#EBECED',
    lightbackground: '#EBECED90',
    darkbackground: '#c9d0d690',
    text: '#170540',
    textmedium: '#717185',
    textlight: '#191a1c85',
    textlightest: '#c0c0c9',
    grey: '#c2cad1',
    greylight: '#ccd3d8',
    blue: '#4A0EE0'
  }
  const { urlCode } = useParams()
  const location = useLocation()
  const root = location.pathname.slice(1)
  // the URL holds each concept id plus its set expression (see urlExpression.js); the set reloads only when the ids change
  const rootEntries = useMemo(() => parseRoot(root), [root])
  const rootKey = rootEntries.map(e => e.id).join(',')
  const [loaded,setLoaded] = useState(false)
  const [selectedConcepts,setSelectedConcepts] = useState([])
  const [rootConcepts,setRootConcepts] = useState()
  const [graphFilter, setGraphFilter] = useState({gender:[-1],age:[-1],source:[-1]})
  const [extent,setExtent] = useState()
  const [mapRoot,setMapRoot] = useState([])
  const [conceptList, setConceptList] = useState([])
  const [searchError, setSearchError] = useState(false)   // the search data request failed (or came back empty)
  const searchLoading = !root && conceptList.length === 0 && !searchError   // landing page waiting for the search data
  const [nodes, setNodes] = useState([])
  const [links, setLinks] = useState([])
  const [zoomedNodes, setZoomedNodes] = useState([])
  const [zoomedLinks, setZoomedLinks] = useState([])
  const [view, setView] = useState('set')
  const [rootLine, setRootLine] = useState()
  const [rootExtent, setRootExtent] = useState()
  const [listIndexes, setListIndexes] = useState()
  const [relationship, setRelationship] = useState('descendants')
  const [openFilters,setOpenFilters] = useState(true)
  const [levelFilter, setLevelFilter] = useState()
  const [classFilter, setClassFilter] = useState(['All'])
  const [descendantsFilter, setDescendantsFilter] = useState([])
  const [excludeList, setExcludeList] = useState([])
  const [pruned, setPruned] = useState(false)
  const navigate = useNavigate()
  const [loading, setLoading] = useState(false)
  const [poset, setPoset] = useState()
  const [subsumesData, setsubsumesData] = useState()
  const [fullTree, setFullTree] = useState({})
  const [crossConnections, setCrossConnections] = useState()
  const [drawingComplete, setDrawingComplete] = useState(true)
  const [initialPrune, setInitialPrune] = useState(false)
  const [apiInfo, setApiInfo] = useState()
  const [visible,setVisible] = useState(false)
  const [removedClasses,setRemovedClasses] = useState([])
  const [hovered,setHovered] = useState([])
  const [colorList,setColorList] = useState([])
  const [fullClassList,setFullClassList] = useState([])
  const [version, setVersion] = useState()
  const [allVocabularies, setAllVocabularies] = useState([])
  const [searchFilter, setSearchFilter] = useState([])
  const [refresh,setRefresh] = useState(false)
  const [inclusions, setInclusions] = useState([])
  const [edges, setEdges] = useState([])
  // const [maxDistance, setMaxDistance] = useState()
  const [subspaces, setSubspaces] = useState()
  const [visitTypeNames, setVisitTypeNames] = useState()
  const [countType,setCountType] = useState('record')
  const [stackData, setStackData] = useState([])
  const [expandedSearch, setExpandedSearch] = useState(true)
  const [showConfirmation, setShowConfirmation] = useState(false)
  const [searchIndex, setSearchIndex] = useState(null)
  const [treeDataArray,setTreeDataArray] = useState()
  const [treeData,setTreeData] = useState()
  const [countsDataArray,setCountsDataArray] = useState()
  const [countsData,setCountsData] = useState()
  const [filteredCounts,setFilteredCounts] = useState()
  const [prevalenceData,setPrevalenceData] = useState()
  const [incidenceData,setIncidenceData] = useState()
  const [personData,setPersonData] = useState()
  const [personFilterData,setPersonFilterData] = useState()
  // the same filter counts with the sex / age / visit selections applied (cross-filtered: each group ignores its own); null while no filter is on
  const [personCrossData,setPersonCrossData] = useState(null)
  const [graphLoading,setGraphLoading] = useState(false)
  // concept ids in the current root that the API reports as not in the data (HTTP 400)
  const [missingConcepts, setMissingConcepts] = useState([])
  const [personVizType,setPersonVizType] = useState('upset')
  const [isMeasurement,setIsMeasurement] = useState()
  const [measurementData,setMeasurementData] = useState([])
  const [filterData,setFilterData] = useState({gender:[],age:[],source:[]})
  const fetchedRef = useRef(false)
  const [nWidth,setNWidth] = useState(200)
  const personMax = 25
  const [yearSelection, setYearSelection] = useState(null)
  const [maxPersonLevel,setMaxPersonLevel] = useState()
  const [stackOrder, setStackOrder] = useState('hierarchy')
  const [annotations,setAnnotations] = useState([{key:'PURCH',year:1995},{key:'REIM',year:1964},{key:'PRIM_OUT',year:2011},{key:'INPAT',year:1969},{key:'OUTPAT',year:1998},{key:'CANC',year:1953},{key:'DEATH',year:1969},{key:'OPER_IN',year:1969},{key:'OPER_OUT',year:1969},{key:'BIRTH_MOTHER',year:1953}])
  const [categories, setCategories] = useState([
    {key:'Long.',codes:['INPAT','OPER_IN','OPER_OUT','OUTPAT','PRIM_OUT','REIM','DEATH','PURCH','CANC']},
    {key:'Reg.',codes:['KANTA','BIOBANK','KIDNEY','VISION','BIRTH_MOTHER']},
    {key:'Drug',codes:['PRESCRIPTION','DELIVERY','PRESCRIPTION_DELIVERY','DELIVERY_KELA','PRESCRIPTION_DELIVERY_KELA']}
  ])

  const maxLevel = useMemo(() => nodes ? d3.max(nodes.map(d => d.distance)) : null,[nodes])
  const fullTreeMax = useMemo(() => fullTree.nodes ? d3.max(fullTree.nodes.map(d => d.distance)) : null,[fullTree.nodes])
  const allClasses = useMemo(() => fullTree.nodes ? fullTree.nodes.map(d => d.class).filter((e,n,l) => l.indexOf(e) === n).filter(d => d !== undefined) : null,[fullTree.nodes,levelFilter])
  const years = useMemo(() => extent ? Array.from({ length: extent[1] - extent[0] + 1 }, (_, i) => extent[0] + i) : null,[extent])

  const fullTreeNodeMap = useMemo(() => {
    const map = new Map()
    if (fullTree.nodes) fullTree.nodes.forEach(n => map.set(n.name, n))
    return map
  }, [fullTree.nodes])

  const allNodesMap = useMemo(() => {
    const map = new Map()
    if (fullTree.allNodes) fullTree.allNodes.forEach(n => map.set(n.name, n))
    return map
  }, [fullTree.allNodes])

  const selectedConceptMap = useMemo(() => {
    return new Map(selectedConcepts.map(c => [c.name, c]))
  }, [selectedConcepts])

  // read-only hooks for AI agents (window.ehrAgent, see AGENTCONTROL/); the ref always holds the latest state
  const agentStateRef = useRef({})
  agentStateRef.current = {
    rootConcepts, treeData, nodes, selectedConcepts, conceptList, view, relationship, countType, loading, graphLoading,
    initialPrune, isMeasurement, extent, yearSelection, graphFilter, stackData, prevalenceData, incidenceData, personData,
    personFilterData, measurementData, getQueryString
  }
  useEffect(() => {
    trackApiRequests(API_BASE_URL)
    // point/say/showCursor/hideCursor only draw the agent cursor overlay; they never change app state
    window.ehrAgent = { ...createEhrAgent(() => agentStateRef.current, API_BASE_URL), ...agentCursorApi }
    initAgentCursor()
    return () => { delete window.ehrAgent }
  }, [API_BASE_URL])
  
  const loadNews = async () => {
    const res = await fetch('/NEWS.md')
    const text = await res.text()
    const firstLine = text.split('\n')[0]
    const index = firstLine.indexOf('v')
    const version = index !== -1 ? firstLine.slice(index) : ""
    setVersion(version)
  }

  const normalizeVisitTypeName = (row) => {
    const rawVisitGroupConceptId = row.visitGroupConceptId ?? row.visit_group_concept_id ?? row.visitgroupconceptid ?? row.concept_id ?? row.conceptId ?? row.conceptid
    const visitGroupConceptId = rawVisitGroupConceptId == null ? undefined : Number(rawVisitGroupConceptId)
    const conceptName = row.conceptName ?? row.concept_name ?? row.conceptname ?? row.name
    const conceptCodeRaw = row.conceptCode ?? row.concept_code ?? row.conceptcode ?? conceptName ?? (visitGroupConceptId != null ? String(visitGroupConceptId) : undefined)
    const conceptCode = typeof conceptCodeRaw === 'string' ? conceptCodeRaw.toUpperCase() : conceptCodeRaw
    return {
      ...row,
      visitGroupConceptId,
      conceptCode,
      conceptName
    }
  }

  const getVisitGroupConceptId = (row) => {
    const rawId = row.visit_group_concept_id ?? row.visitGroupConceptId ?? row.visit_source_group_concept_id ?? row.visitSourceGroupConceptId ?? row.concept_id ?? row.conceptId
    return rawId == null ? undefined : Number(rawId)
  }

  function getCollapsedPosition(len,cx,index,gap=15) {
      const adjustment = len % 2 !== 0 ? 0 : gap/2
      const median = Math.floor(len/2) 
      let position = 0
      if (index >= median) position = cx + ((index - median) * gap) + adjustment
      else position = cx - ((median - index) * gap) + adjustment
      return position
  }

  // set filtered counts and extent when selections change
  useEffect(() => {
    // all counts data
    const counts = selectedConcepts.filter(d => !d.leaf).map(d => d.data.code_counts).flat()
    const descendantCounts = selectedConcepts.filter(d => d.leaf).map(d => ({name:d.name,counts:d.data.descendant_code_counts}))
    const allCounts = [...counts,...descendantCounts.map(d => d.counts).flat()]
    const countsObj =  {counts:counts,descendantCounts:descendantCounts,all:allCounts} 

    // apply graph filters if active
    let filtered = {}
    if (!graphFilter.gender.includes(-1) || !graphFilter.age.includes(-1) || !graphFilter.source.includes(-1)) {
      let counts = countsObj.counts
      if (!graphFilter.gender.includes(-1)) counts = counts.filter(e => graphFilter.gender.includes(e.gender_concept_id))
      if (!graphFilter.age.includes(-1)) counts = counts.filter(e => graphFilter.age.includes(e.age_decile))
      if (!graphFilter.source.includes(-1)) counts = counts.filter(e => graphFilter.source.includes(getVisitGroupConceptId(e)))
      let dCounts = []
      countsObj.descendantCounts.forEach(obj => {
        let counts = obj.counts
        if (!graphFilter.gender.includes(-1)) counts = counts.filter(e => graphFilter.gender.includes(e.gender_concept_id))
        if (!graphFilter.age.includes(-1)) counts = counts.filter(e => graphFilter.age.includes(e.age_decile))
        if (!graphFilter.source.includes(-1)) counts = counts.filter(e => graphFilter.source.includes(getVisitGroupConceptId(e)))
        dCounts.push(counts)
      })
      const descendantCounts = countsObj.descendantCounts.map((obj,i) => ({...obj,counts:dCounts[i]}))
      const allCounts = [...counts,...descendantCounts.map(d => d.counts).flat()]
      filtered = {counts:counts,descendantCounts:descendantCounts,all:allCounts}
    } else {filtered = countsObj} 

    // extent
    if (!yearSelection) {
      let extent1 = []
      let extent2 = rootExtent
      let selectedExtent = d3.extent(filtered.all.map(d => d.calendar_year)) 
      if (!selectedExtent[0] || !selectedExtent[1]) setExtent(extent2)
      else {
          if (selectedExtent[0] <= extent2[0]) extent1[0] = selectedExtent[0] 
          else extent1[0] = extent2[0]
          if (selectedExtent[1] >= extent2[1]) extent1[1] = selectedExtent[1] 
          else extent1[1] = extent2[1]
          setExtent(extent1) 
      }  
    }
    setFilteredCounts(filtered)
  },[selectedConcepts,graphFilter])

  // make stack data 
  function getStack() {
    if (!filteredCounts || filteredCounts.all.length === 0) return []

    const rollupA = new Map()
    for (const row of filteredCounts.counts) {
      const year = row.calendar_year
      const id = row.concept_id
      const key = `${year}__${id}`
      const current = rollupA.get(key) ?? 0
      const value = row.node_record_counts ?? 0
      rollupA.set(key, current + value)
    }

    const rollupB = new Map()
    for (const item of filteredCounts.descendantCounts) {
      const id = item.name
      for (const row of item.counts) {
        const year = row.calendar_year
        const key = `${year}__${id}`
        const current = rollupB.get(key) ?? 0
        const value = row.node_record_counts ?? 0
        rollupB.set(key, current + value)
      }
    }

    const rollupMap = new Map([...rollupA, ...rollupB])
    const yearConceptMap = new Map()
    for (const [key, value] of rollupMap.entries()) {
      const [year, id] = key.split('__')
      const y = +year
      if (!yearConceptMap.has(y)) yearConceptMap.set(y, {})
      yearConceptMap.get(y)[id] = value
    }
    const conceptNames = selectedConcepts.map(d => d.name)
    const allYears = new Set([...years, ...yearConceptMap.keys()])

    const finalData = Array.from(allYears).map(year => {
      const row = yearConceptMap.get(year) || {}
      const filled = {}
      for (const name of conceptNames) {
        filled[name] = row[name] ?? 0
      }
      return { ...filled, year }
    })
    return finalData.sort((a, b) => a.year - b.year)
  }
  useEffect(() => {setStackData(getStack())}, [filteredCounts])

  const resetRef = useRef(false)
  const drawnGroup = useRef(null)

  // GRAPH FILTER DATA
  useEffect(() => {
    let genderDataVar = []
    let ageDataVar = []
    const genders = [8507,8532]
    const ages = [0,1,2,3,4,5,6,7,8,9]
    if (!filteredCounts) return 
    if (filteredCounts.all.length > 0) {
      if (visitTypeNames && extent) {
        if (countType === 'record' || countType === 'measurement') {
          // cross-filtering: each group's numbers ('sum') count only the records the OTHER groups' selections keep;
          // 'total' ignores every selection (drawn as a faint ghost behind the filtered value)
          const inExtent = e => e.calendar_year >= extent[0] && e.calendar_year <= extent[1]
          const keep = {
            gender: e => graphFilter.gender.includes(-1) || graphFilter.gender.includes(e.gender_concept_id),
            age: e => graphFilter.age.includes(-1) || graphFilter.age.includes(e.age_decile),
            source: e => graphFilter.source.includes(-1) || graphFilter.source.includes(getVisitGroupConceptId(e)),
          }
          const rows = selectedConcepts.flatMap(d => (d.leaf ? d.data.descendant_code_counts : d.data.code_counts).filter(inExtent))
          // totals and cross-filtered sums per value of one group
          const tally = (group, valueOf) => {
            const others = Object.keys(keep).filter(k => k !== group).map(k => keep[k])
            const total = new Map(), sum = new Map()
            rows.forEach(e => {
              const v = valueOf(e), n = e.node_record_counts ?? 0
              total.set(v, (total.get(v) ?? 0) + n)
              if (others.every(f => f(e))) sum.set(v, (sum.get(v) ?? 0) + n)
            })
            return v => ({ sum: sum.get(v) ?? 0, total: total.get(v) ?? 0 })
          }
          const genderOf = tally('gender', e => e.gender_concept_id)
          const ageOf = tally('age', e => e.age_decile)
          const sourceOf = tally('source', e => getVisitGroupConceptId(e))
          // gender
          genders.forEach(g => genderDataVar.push({id:g, ...genderOf(g)}))
          // age
          ages.forEach(a => ageDataVar.push({id:a, ...ageOf(a)}))
          ageDataVar = ageDataVar.sort((a,b) => a.id - b.id)
          // source
          const sourceItem = d => ({id:d.visitGroupConceptId,code:d.conceptCode,name:d.conceptName,...sourceOf(d.visitGroupConceptId)})
          const sourceDataVar = categories.map(obj => ({key:obj.key,codes:visitTypeNames.filter(d => obj.codes.includes(d.conceptCode)).map(sourceItem)}))
          const categorizedCodes = new Set(categories.map(obj => obj.codes).flat())
          const otherCodes = visitTypeNames
            .filter(d => !categorizedCodes.has(d.conceptCode))
            .map(sourceItem)
          if (otherCodes.length > 0) sourceDataVar.push({key:'Other',codes:otherCodes})
          // order by the unfiltered totals, so the visit types don't reshuffle as filters change
          const sorted = sourceDataVar.map(obj => ({...obj,codes:obj.codes.sort((a,b) => a.total - b.total)}))
          setFilterData({gender:genderDataVar,age:ageDataVar,source:sorted,countType})
        } 
        else if ((countType === 'person' || countType === 'prevalence' || countType === 'incidence') && personFilterData) {
          if (personFilterData.length > 0) {
            // 'total' from the unfiltered counts, 'sum' from the cross-filtered ones (the API leaves out values that drop to 0)
            const crossSum = new Map((personCrossData ?? []).map(f => [f.filter + ':' + f.stratum, f.person_counts]))
            const sumOf = f => personCrossData ? (crossSum.get(f.filter + ':' + f.stratum) ?? 0) : f.person_counts
            // gender
            genderDataVar = personFilterData.filter(f => f.filter === 'sex').map(f => ({id:f.stratum,sum:sumOf(f),total:f.person_counts}))
            // age
            ageDataVar = personFilterData.filter(f => f.filter === 'age').map(f => ({id:f.stratum,sum:sumOf(f),total:f.person_counts}))
            ageDataVar = ageDataVar.sort((a,b) => a.id - b.id)
            // source
            const filterList = personFilterData.filter(f => f.filter === 'visit').map(f => ({id:f.stratum,code:visitTypeNames.find(n => n.visit_group_concept_id === f.stratum).concept_code,name:visitTypeNames.find(n => n.visit_group_concept_id === f.stratum).concept_name,sum:sumOf(f),total:f.person_counts}))
            const byCategory = categories.map(obj => ({...obj,codes:filterList.filter(f => obj.codes.includes(f.code))}))
              .filter(obj => obj.codes.length > 0)
            const categorizedCodes = new Set(categories.map(obj => obj.codes).flat())
            const otherCodes = filterList.filter(f => !categorizedCodes.has(f.code))
            if (otherCodes.length > 0) byCategory.push({key:'Other',codes:otherCodes})
            const sorted = byCategory.map(obj => ({...obj,codes:obj.codes.sort((a,b) => a.total - b.total)}))
            setFilterData({gender:genderDataVar,age:ageDataVar,source:sorted,countType})
          }
        }
      } 
    } else setFilterData({gender:[],age:[],source:[],countType})
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filteredCounts,personFilterData,personCrossData,extent,countType,graphFilter])

  const maxGender = useMemo(() => {if (filterData.gender && filterData.gender.length > 0) return filterData.gender.reduce((max, obj) => obj.sum > max.sum ? obj : max).id},[filterData.gender])

  // tree positioning
  function linearEmbedding(profiles,ids = Array.from({length:profiles.length},(_,n)=>n), cells = 12, iterations = profiles.length*profiles[0].length, learningRate = 0.1, seed=42) { 
      
    cells = profiles.length * 2 //we want every two sets to have a union between them (resolution can increase interpolating the two)
    
    const intersectionSize = (a,b) => a.filter((e,n)=>e===1&&b[n]===1).length
    const unionSize = (a,b) => a.filter((e,n)=>e===1||b[n]===1).length
    const jaccardDistance = (a,b) => 1-intersectionSize(a,b)/unionSize(a,b)
    const U = (a,b) => a.map((e,n)=>e = b[n]===1?1:e) 
    //randU is a seeded random union operation that creates a pseudounion between two sets (i.e. something that tends to have a low jaccard distance to the union)
    const seededRandom = (n,seed,bias=2) => Math.sin(n * seed) > 0.2 || n%bias===0 //biased towards true
    const randU = (a,b,bias) => a.map((e,n,l)=>e = b[n]===1?seededRandom(n,10,bias)?e:1:e) 
    const interpolation = (a,b,bias) => a.map((e,n)=>e = b[n]===e ? e : (seededRandom(n,10,bias)?b[n]:e)) 
    

    let neurons = Array.from({ length: cells }, (_, N) => ({
        position: N,
        weights: [...Array(profiles[0].length).fill(0)].map((_, n) => 
            seededRandom(n,10*N) > 0.5 ? 0 : 1  
        ),
        bmus: [],
        bmusID: [],
        ref: []
    }));
            
    // Helper function to update weights
    
    const updateWeights = (neuron, profile, intensity) => {
        const bias = iterations - Math.ceil(intensity*100)+1
        neuron.weights = interpolation(neuron.weights,profile,bias)
        // for (let i = 0; i < neuron.weights.length; i++) {
        //     //neuron.weights[i] += rate * (profile[i] - neuron.weights[i]);
        //     const w = neuron.weights[i] + rate * (profile[i] - neuron.weights[i]);
        //     if(w > 0) {
        //         neuron.weights[i] = w
        //     }else{
        //         neuron.weights[i] = 0
        //     }
        // }
    };

    //TODO –> smoother learning spike (more neighbors)
    //TODO –> EITHER nested subspace sorting – OR add interpolated neurons if neighbor has one
    //?CONSIDER A GENERATOR FUNCTION THAT YIELDS AND IS TIED INDIRECTLY TO A LIST
    for (let t = 0; t < iterations; t++) {
        const rate = learningRate * (1 - t / iterations); // Decaying learning rate

        profiles.forEach(profile => {
            // Step 1: Find the Best Matching Unit (BMU)
            let bmuIndex = 0;
            let w = Infinity;
            
            neurons.forEach((neuron, index) => {
                const dist = jaccardDistance(neuron.weights, profile);
                if (dist < w) {
                    w = dist;
                    bmuIndex = index;
                }
            });
            

            // Step 2: Update weights of the BMU and its neighbors
            
            for (let i = 0; i < cells; i++) {
                // Calculate neighborhood influence
                const distance =Math.abs(bmuIndex - i)
                const influence = Math.exp(-distance / (2 * (1 - t / iterations)));
                
                // Update weights
                updateWeights(neurons[i], profile, rate * influence);
            }
        });
    }

    profiles.forEach((profile, n) => {
        
        let bmuIndex = 0;
        let w = Infinity;

        neurons.forEach((neuron, index) => {
            const dist = jaccardDistance(neuron.weights, profile);
            if (dist < w) {
                w = dist;
                bmuIndex = index;
            }
        });
        
        
        neurons[bmuIndex].bmus.push(profile);
        neurons[bmuIndex].bmusID.push(ids[n]);  // Usa ids[n] invece di n
        neurons[bmuIndex].ref.push(ids[n]);     // Questo è ridondante ora
        
    });


    // Return SOM object
    return { 
        neurons , 
        getNeuron : function(id){ return this.neurons.find(neuron=>neuron.bmusID.includes(id)).position} ,
        // toHue : d3.scaleLinear([0,cells],[0,360])
    };
            

  }
  const propagate = (layers,start,f,sorted=false) => {
    const above = layers.slice(0, start).reverse()
    const below = layers.slice(start + 1)
    below.forEach(l => f(l,layers.indexOf(l),'up',sorted))
    above.forEach(l => f(l,layers.indexOf(l),'down',sorted))
  }
  const bottomUp = (layers,f,sorted=false) => {
    for (let i = layers.length-2; i >= 0; i--) {
        f(layers[i],i,'down',sorted)
    }
  }
  function spreadAroundCentroid(nodes,centroid,w) {
    const adjustment = nodes.length % 2 !== 0 ? 0 : w/2
    const median = Math.floor(nodes.length/2) 
    const spreadPositions = nodes.map((n,i) => ({node:n,x:i >= median ? centroid+((i-median)*w)+adjustment : centroid-((median-i)*w)+adjustment}))
    return spreadPositions
  }
  const barycenterSort = (sets, ids) => {
    const order = [...ids];
    
    const supersetCount = i => ids.filter(j => j !== i && po.isSubset(sets[ids.indexOf(i)], sets[ids.indexOf(j)])).length;
    const toMove = [...ids].sort((a, b) => supersetCount(b) - supersetCount(a));

    for (const node of toMove) {
        const nodeVec = sets[ids.indexOf(node)];
        const supersets = order.filter(j => j !== node && po.isSubset(nodeVec, sets[ids.indexOf(j)]));
        if (supersets.length === 0) continue;

        const positions = supersets.map(s => order.indexOf(s));
        const mid = Math.round(positions.reduce((a, b) => a + b, 0) / positions.length);

        order.splice(order.indexOf(node), 1);
        order.splice(mid, 0, node);
    }

    return order;
  }
  function isTree(poset,nodes,edges,suprema) {
    const supremaChildren = suprema.map(s => poset.getLower(s)).flat().filter((e,n,l) => l.indexOf(e) === n)
    const ignoreSuprema = suprema.length > 1 && supremaChildren.length === 1
    return edges.length === nodes.length - 1 && (suprema.length === 1 || ignoreSuprema)
  }
  function linearLayout(poset,edges,width,unFilteredPoset=null) {
    const unit_w = width
    let bbIds = []
    const nodes = poset.elements 
    const layers = unFilteredPoset ? unFilteredPoset.layers.map(layer => layer.filter(e => nodes.includes(e))).filter(layer => layer.length > 0) : poset.layers
    const tree = isTree(poset,nodes,edges,poset.analytics.suprema)

    function sortLayersByX(layers) {
      return layers.map(layer => layer.sort((a,b) => poset.featureOf(a,'x') - poset.featureOf(b,'x')))
    }
    function getCenter(ids) {
      return (Math.min(...poset.featureOf(ids,'x')) + Math.max(...poset.featureOf(ids,'x'))) / 2
    }

    const setX = (e,l,direction,sorted=false) => {
      if (e) {
        let idealPositions = []
        let sortedPositions = []
        let shiftToEnd = []
        const lowerLayer = e.map(n => poset.getLower(n).filter(d => d !== n)).flat()
        const upperLayer = e.map(n => poset.getUpper(n).filter(d => d !== n)).flat().filter((e,n,l) => l.indexOf(e) === n)

        function shiftPositionsByGroup(group,sortedPositions,w) {
          const ref = group[0]
          const prevGroup = sortedPositions[sortedPositions.length-1]
          const prev = prevGroup[prevGroup.length-1]
          if (ref.x < prev.x || ref.x-prev.x < w) {
            const shifted = group.map((d,i) => ({node:d.node,x:prev.x+w+(w*i)}))
            sortedPositions = [...sortedPositions,shifted]
          } else sortedPositions = [...sortedPositions,group] 
          return sortedPositions
        }

        e.forEach(node => {
          let x
          const refs = direction === 'up' ? poset.getUpper(node).filter(n => n !== node) : poset.getLower(node).filter(n => n !== node)
          const values = poset.featureOf(refs, "x").filter(v => v !== undefined)
          const sum = d3.sum(values)
          if (values.length !== 0) x = sum === 0 ? 0 : sum / values.length
          if (x == null) {
            if (poset.featureOf(node,'x') == null || !sorted) x = 0
            else  x = poset.featureOf(node,'x')
          }
          if (x !== null) {
            // full dangling layer with nothing below and max one shared parent above, spread around center of lowest layer
            if (sorted && lowerLayer.length === 0 && upperLayer.length <= 1) {
              x = getCenter(layers[0])
              idealPositions.push({node:node,x:x}) 
            }
            // dangling node in layer
            else if (sorted && poset.getLower(node).filter(n => n !== node).length === 0 && poset.getUpper(node).filter(n => n !== node).length === 0) shiftToEnd.push(node)
            else idealPositions.push({node:node,x:x}) 
          }
        })

        const groups = new Map()
        for (const obj of idealPositions) {
          if (!groups.has(obj.x)) groups.set(obj.x, [])
          groups.get(obj.x).push(obj)
        }
        let groupedByPosition = Array.from(groups.values())

        if (!sorted) groupedByPosition = groupedByPosition.sort((a,b) => a[0].x - b[0].x)
        groupedByPosition.forEach(groupArray => {
          let group
          let nodes = groupArray.map(d => d.node)
          let value = groupArray[0].x
          if (groupArray.length > 1) {
            group = spreadAroundCentroid(nodes,value,unit_w)
            if (sortedPositions.length === 0) sortedPositions.push(group)
            else sortedPositions = shiftPositionsByGroup(group,sortedPositions,unit_w)  
          } else {
            group = nodes.map(n => ({node:n,x:value}))
            if (sortedPositions.length === 0) sortedPositions.push(group)
            else sortedPositions = shiftPositionsByGroup(group,sortedPositions,unit_w)
          }
        })
        const min = d3.min(sortedPositions.flat().map(d => d.x))
        shiftToEnd.forEach((node,i) => poset.featureOf(node,'x',min - unit_w - (i*unit_w)))
        sortedPositions.flat().forEach(d => poset.featureOf(d.node,'x',d.x))  
      }
    }

    if (layers.length === 0) return

    if (layers.length === 1) {
      let acc = 0
      nodes.forEach(id => {
        const x = acc + unit_w/2
        poset.featureOf(id,"x",x)
        acc += unit_w
      })
    }

    else {
      let L = 0
      bbIds = layers[L]
      if (!tree) {

        // **** GET BB **** //
        // L = po.getBarycenter(poset)
        const bb = layers.map((l,n)=>({n:n, l:l, deg:l.length === 0 ? 0 : l.map(node=>poset.featureOf(node,"node_degree")).reduce((acc,el)=>acc+el)})).sort((a,b)=>b.deg-a.deg)[0]
        const midPoint = Math.trunc((layers.length-1)/2)
        L = bb.n > midPoint ? bb.n : midPoint 

        const i = unFilteredPoset ? unFilteredPoset.layers.findIndex(l => layers[L].some(id => l.includes(id))) : L
        const pos = unFilteredPoset ? unFilteredPoset : poset
        const scores = tree ? po.boundScores(pos,i) : po.dominanceScores(pos,i) 
        const {ids,subspaces} = po.findSubspaces(scores)
        bbIds = subspaces.map((ssp,n)=>{
            const LE = linearEmbedding(ssp,ids[n])
            if(ssp.length>1){
                const sets = LE.neurons.flatMap(neu=>neu.bmus)
                const sspids = LE.neurons.flatMap(neu=>neu.bmusID)
                return barycenterSort(sets, sspids)
            }
            return LE.neurons.flatMap(neu=>neu.bmusID)
        }).flat().filter(id => nodes.includes(id))
      }

      let acc = 0
      bbIds.forEach(id => {
        const x = acc + unit_w/2
        poset.featureOf(id,"x",x)
        acc += unit_w
      })

      propagate(layers,L,setX)
      let sortedLayers = sortLayersByX(layers)
      bottomUp(sortedLayers,setX,true)
    }
  }
  function spaceSubspaces(posets,width) {
    const unit_w = width
    posets.forEach((pos,index) => {
      if (index > 0 && posets[index-1].elements.length > 0) {
          const prevMax = d3.max(posets[index-1].featureOf(posets[index-1].elements,'x'))
          const thisMin = d3.min(pos.featureOf(pos.elements,'x'))  
          const ideal = prevMax + (unit_w*2)
          if (thisMin !== ideal) {
            const adjustment = ideal - thisMin
            pos.elements.forEach(node => pos.featureOf(node,'x',pos.featureOf(node,'x') + adjustment))
          }  
        }  
    }) 
  }

  function generateColor(id) {
    const hash = CryptoJS.MD5(id.toString()).toString()
    const hashSubstr = hash.substring(0, 6)
    const hexColor = '#' + hashSubstr
    function hexToRgb(hex) {
        const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex)
        if (result) {
            const r = parseInt(result[1], 16)
            const g = parseInt(result[2], 16)
            const b = parseInt(result[3], 16)
            return `rgb(${r}, ${g}, ${b})`
        }
        return null
    }
    return hexToRgb(hexColor)
  }

  function getMapColor(baseColor, index, total) {
    const hsl = d3.hsl(baseColor)
    const s = Math.max(hsl.s * 0.55, 0.15)
    const minL = 0.30, maxL = 0.75
    const t = total > 1 ? index / (total - 1) : 0.5
    const l = minL + t * (maxL - minL)
    return d3.hsl(hsl.h, s, l).toString()
  }

  // toggles: put the white slider exactly over the selected tab (measured, so it works whatever the tab widths)
  function moveSlider(index,w,id) {
      const slider = document.getElementById('slider-'+id)
      const tab = slider && slider.parentElement.querySelectorAll('.toggle-itm')[index]
      if (!tab || tab.offsetWidth === 0) return   // toggle not shown yet: the owner re-positions it once visible
      slider.style.left = tab.offsetLeft + 'px'
      slider.style.width = tab.offsetWidth + 'px'
  }

  function getCounts(data,col) {
    // if (col === 'node_hll_person_counts') {
    //   async function getPersonCounts() {
    //     const sketches = data
    //       .filter(d => d[col])
    //       .map(d => d[col])

    //     return sketches.length > 0 ? await runMerge(sketches) : 0
    //   }
    //   return getPersonCounts()
    // } 
    // else {
      let sum = 0;
      data.forEach(d => sum += d[col])
      return sum  
    // }
  }

  function getAllDescendants(relationships, rootId, descendants) {
    const immediateChildren = relationships
      .filter(r => r.parent_concept_id === rootId && r.child_concept_id !== rootId)
      .filter(r => r.levels !== '-1')
      .map(r => r.child_concept_id)

    for (const child of immediateChildren) {
      if (!descendants.includes(child)) { 
        descendants.push(child)
        getAllDescendants(relationships, child, descendants)
      }
    }
    return descendants
  }

  function getConceptInfo(id) {return treeData.concepts.find(n => n.concept_id === id)}

  function getInclusions(roots, nodeMap, id, eList, dFilter, descendants) {
    const eSet = eList instanceof Set ? eList : new Set(eList)
    const dSet = dFilter instanceof Set ? dFilter : new Set(dFilter)
    const descSet = new Set(descendants)
    // const nodeMap = new Map(nodes.map(n => [n, n]))

    if (eSet.has(id) && !dSet.has(id)) return []

    const idNode = nodeMap.get(id)

    if (dSet.has(id)) {
      let stillIncluded = roots
        .filter(r => r !== id && nodeMap.get(r).distance < idNode.distance && !eSet.has(r) && !dSet.has(r))
        .flatMap(r => nodeMap.get(r).descendants
          .filter(d => d !== r)
          .filter(d => classFilter.includes('All') ? true : classFilter.includes(nodeMap.get(d).class))
        )
        .filter(d => descSet.has(d))
      const rootStillIncluded = descendants.filter(d => roots.includes(d) && !eSet.has(d))
      stillIncluded = [...stillIncluded, ...rootStillIncluded]
      if (!eSet.has(id)) {
        return stillIncluded.includes(id) ? stillIncluded : [...stillIncluded, id]
      }
      return stillIncluded.filter(d => d !== id)
    } else {
      let stillExcluded = roots
        .filter(r => r !== id && nodeMap.get(r).distance < idNode.distance && eSet.has(r) && !dSet.has(r))
        .flatMap(r => nodeMap.get(r).descendants
          .filter(d => d !== r)
          .filter(d => classFilter.includes('All') ? true : classFilter.includes(nodeMap.get(d).class))
        )
        .filter(d => descSet.has(d))
      const rootExclusions = descendants.filter(d => roots.includes(d) && eSet.has(d))
      const rootDescendantExclusions = rootExclusions
        .filter(r => !dSet.has(r))
        .flatMap(r => nodeMap.get(r).descendants
          .filter(d => d !== r)
          .filter(d => classFilter.includes('All') ? true : classFilter.includes(nodeMap.get(d).class))
        )
      const stillExcludedSet = new Set([...stillExcluded, ...rootExclusions, ...rootDescendantExclusions])
      return descendants.filter(d => !stillExcludedSet.has(d))
    }
  }

  function updateInclusions(relationship, countType, updateWidth = false) {
    let newInclusions = []
    let mappings = []

    if (relationship === 'descendants') {
      const nodeNameSet = new Set(nodes.map(n => n.name))
      newInclusions = [...new Set(
        rootConcepts.flatMap(r =>
          nodeNameSet.has(r)
            ? getInclusions(rootConcepts, fullTreeNodeMap, r, excludeList, descendantsFilter, nodes.find(n => n.name === r).descendants)
            : getInclusions(rootConcepts, fullTreeNodeMap, r, excludeList, descendantsFilter,
                fullTreeNodeMap.get(r).descendants.filter(d => classFilter.includes('All') ? true : classFilter.includes(fullTreeNodeMap.get(d).class)))
        )
      )].filter(i => countType === 'record' ? fullTreeNodeMap.get(i).record_counts !== 0 : fullTreeNodeMap.get(i).person_counts !== 0)
      setMapRoot([])
    } else {
      const nodeNameSet = new Set(nodes.map(n => n.name))
      newInclusions = [...new Set(
        rootConcepts.flatMap(r =>
          nodeNameSet.has(r)
            ? getInclusions(rootConcepts, fullTreeNodeMap, r, excludeList, descendantsFilter, nodes.find(n => n.name === r).descendants)
            : getInclusions(rootConcepts, fullTreeNodeMap, r, excludeList, descendantsFilter,
                fullTreeNodeMap.get(r).descendants.filter(d => classFilter.includes('All') ? true : classFilter.includes(fullTreeNodeMap.get(d).class)))
        )
      )].flatMap(i => fullTreeNodeMap.get(i).mappings.map(m => m.name))
        .filter(i => countType === 'record' ? fullTree.mappings.find(n => n.name === i).record_counts !== 0 : fullTree.mappings.find(n => n.name === i).person_counts !== 0)
      const allMappings = nodes.filter(n => n.mappings.length > 0).map(n => n.name)
      setMapRoot(allMappings)
      mappings = allMappings
    }
    updateConcepts(newInclusions, updateWidth, mappings)
  }

  function updateConcepts(inclusionList,updateW=false,mappings=null) {
    const inclusionSet = new Set(inclusionList)
    const nodeMap = new Map(fullTree.nodes.map(n => [n.name, n]))
    const allNodeMap = new Map(fullTree.allNodes.map(n => [n.name, n]))
    const nodeNameSet = new Set(nodes.map(n => n.name))

    let newNodes = nodes
        .map(e => ({
            ...e,
            // Set: a mapping shared by several descendants is only counted once
            included_descendants: [...new Set([...e.descendants.filter(d => inclusionSet.has(d)),...e.descendants.map(d => nodeMap.get(d).mappings.map(m => m.name)).flat().filter(d => inclusionSet.has(d))])]
        }))
        .map(e => ({
            ...e,
            descendant_record_counts:d3.sum(e.included_descendants, name => allNodeMap.get(name)?.record_counts ?? 0),
            descendant_person_counts:d3.sum(e.included_descendants, name => allNodeMap.get(name)?.person_counts ?? 0),
            leaf: e.included_descendants.filter(d => d !== e.name  && !e.mappings.map(m => m.name).includes(d)).length > 0 && ((e.distance === maxLevel && !links.map(d => d.source).map(d => d.name).includes(e.name)) && e.levels !== '-1') ? true : false}
        ))

    // UPDATE CONNECTIONS BASED ON INCLUSIONS -> REMOVED

    // let newConnections = crossConnections
    //     .filter(c => inclusionList.includes(c.child) || fullTree.nodes.find(n => n.name === c.child).mappings.map(m => m.name).some(item => inclusionList.includes(item)))
    //     .map(d => ({...d,parents:d.parents.filter(p => nodeNameSet.has(p)).filter(p => newNodes.filter(d => d.name === p)[0]?.leaf)}))
    // newConnections = newConnections.filter(d => d.parents.length > 1)
    
    // newNodes = newNodes.map(e => ({
    //   ...e,
    //   connections: newConnections.filter(c => c.parents.includes(e.name)).map(d => ({...d,source:e.name}))
    // }))
    
    let isPruned = false
    newNodes.filter(d => d.leaf).forEach(d => d.children.length > 0 ? isPruned = true : null)

    setPruned(isPruned)
    setInclusions(inclusionList)
    if (!updateW) setNodes(newNodes)
    else updateWidth(mappings,newNodes)
  }

  function updateWidth(openedMappings,nList=false) {
    let n = nodes
    if (nList) n = nList
    let positions = {}
    poset.forEach((pos,i) => linearLayout(pos,edges,nWidth,subspaces[i]))
    spaceSubspaces(poset,nWidth)
    poset.forEach(pos => pos.elements.forEach(e => positions[e] = pos.featureOf(e,'x')))

    const nodeList = n.map(d => d.name)
    let nodesArray = spreadForOpenMappings(n.map(d => ({...d,x:positions[d.name]})), openedMappings, nWidth)
        .map(e => ({...e,mappings: e.mappings.map(map => ({...map,source: e}))}))
    nodesArray = nodesArray.map(d => ({...d,connections:d.connections.map(c => ({...c,x:d.x,mid:getMidX(c.parents,nodesArray)}))}))
    const linksArray = links.map(d=>({source: nodesArray[nodeList.indexOf(d.source.name)], target: nodesArray[nodeList.indexOf(d.target.name)]}))
    setNodes(nodesArray)
    setLinks(linksArray)    
  }

  // Open mappings are drawn MAP_OFFSET to the left ("Mapped from") and right ("Maps to") of their concept
  // (getMap in sideBar.jsx). Instead of spacing out the whole tree, widen only the gaps next to open concepts:
  // for neighbouring concepts in the same layer, the gap must fit the base width plus any open mapping columns
  // between them. Shifting everything from the right-hand concept onwards keeps left-to-right order and
  // alignment across layers, and only ever widens gaps, so earlier fixes stay valid.
  // Vertical room for mapping stacks is handled separately (genHeight in sideBar.jsx).
  function spreadForOpenMappings(nodeList, openRoots, baseWidth) {
    const MAP_OFFSET = 200
    const open = new Set(openRoots)
    if (open.size === 0) return nodeList
    const x = new Map(nodeList.filter(d => d.x != null).map(d => [d.name, d.x]))
    const room = (node, direction) => open.has(node.name) && node.mappings.some(m => m.direction === direction) ? MAP_OFFSET : 0

    const pairs = []
    d3.group(nodeList.filter(d => x.has(d.name)), d => d.distance).forEach(layer => {
      const sorted = [...layer].sort((a, b) => x.get(a.name) - x.get(b.name))
      for (let i = 0; i < sorted.length - 1; i++) {
        const extra = room(sorted[i], 1) + room(sorted[i + 1], -1)
        if (extra > 0) pairs.push({ a: sorted[i].name, b: sorted[i + 1].name, required: baseWidth + extra })
      }
    })

    pairs.sort((p, q) => x.get(p.a) - x.get(q.a))
    pairs.forEach(({ a, b, required }) => {
      const xa = x.get(a), xb = x.get(b)
      const shortfall = required - (xb - xa)
      if (xb <= xa || shortfall <= 0) return
      x.forEach((value, name) => { if (value >= xb) x.set(name, value + shortfall) })
    })
    return nodeList.map(d => x.has(d.name) ? { ...d, x: x.get(d.name) } : d)
  }

  function getMidX(ids,nodeList) {
      let xPositions = []
      ids.forEach(id => xPositions.push(nodeList.filter(d => d.name === id)[0].x))
      const midX = d3.sum(xPositions)/xPositions.length
      return midX
  }

  function deepEqual(a, b) {
    if (a === b) return true
    if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) {
      return false
    }
    const keysA = Object.keys(a)
    const keysB = Object.keys(b)
    if (keysA.length !== keysB.length) return false
    return keysA.every(key =>
      keysB.includes(key) && deepEqual(a[key], b[key])
    )
  }

  function buildSearchIndex(concepts, maxPrefixLength = 4) {
    const nameIndex = new Map()
    const codeIndex = new Map()
    const idIndex = new Map()

    function addToIndex(index, value, conceptIndex) {
      if (!value) return
      const maxLength = Math.min(value.length, maxPrefixLength)
      for (let i = 1; i <= maxLength; i++) {
        const prefix = value.slice(0, i)
        let matches = index.get(prefix)
        if (!matches) {
          matches = []
          index.set(prefix, matches)
        }
        matches.push(conceptIndex)
      }
    }

    concepts.forEach((d, index) => {
      addToIndex(nameIndex, d._name, index)
      addToIndex(codeIndex, d._code, index)
      addToIndex(idIndex, d._id, index)
    })
    return {
      name: nameIndex,
      code: codeIndex,
      id: idIndex
    }
  }

  function prunePersonCounts() {
    const objects = [...nodes,...nodes.map(n => n.mappings).flat()].filter(d => d.distance !== 0)
    const distances = [...new Set(objects.map(d => d.distance))].sort((a, b) => b - a)
    for (const distance of distances) {
        const filtered = objects.filter(d => d.distance < distance)
        if (filtered.length < personMax) {
          setLevelFilter(distance-1)
          setMaxPersonLevel(distance-1)
          d3.select('#open-levels').style('display', 'block')
          d3.select('#close-levels').style('display', 'none')  
          d3.select('#dropdown-levels').style('visibility','hidden') 
          d3.select('#header-levels').classed('filterActive', distance-1 < fullTreeMax ? true : false)
          return
        }
    }
  }

  function getFilterQueryString(withStrata = false) {
    let mapLeaf = []
    let mappingData = []
    if (relationship === 'mappings') mapLeaf = selectedConcepts.filter(c => c.leaf)
    const mappingsToAdd = mapLeaf.map(c => nodes.find(n => n.name === c.name).mappings).flat().filter(m => inclusions.includes(m.name))
    let conceptData = selectedConcepts.filter(c => !mapLeaf.map(l => l.name).includes(c.name)).map(concept => ({name:concept.name.toString(),type: concept.map ? 'M' : 'S',include: concept.leaf ? 'D' : ''}))
    if (mappingsToAdd.length > 0) mappingData = mappingsToAdd.map(m => ({name:m.name.toString(),type:'M',include:''}))
    conceptData = [...conceptData,...mappingData]
    const obj = { conceptIds: conceptData.map(d => `${d.name}${d.type}${d.include}`).join(','),yearsRange:yearSelection ? yearSelection[0] + ',' + yearSelection[1] : extent[0] + ',' + extent[1] }
    // cross-filtered counts: the selected strata too (the API leaves each group's own selection out of its numbers)
    if (withStrata) {
      if (!graphFilter.gender.includes(-1)) obj.sexStratum = graphFilter.gender.join(',')
      if (!graphFilter.age.includes(-1)) obj.ageStratum = graphFilter.age.join(',')
      if (!graphFilter.source.includes(-1)) obj.visitStratum = graphFilter.source.join(',')
    }
    return Object.entries(obj)
      .filter(([key, value]) => value !== '')
      .map(([key, value]) => `${key}=${value}`)
      .join('&')
  }

  function getQueryString() {
    let mapLeaf = []
    let mappingData = []
    if (relationship === 'mappings') mapLeaf = selectedConcepts.filter(c => c.leaf)
    const mappingsToAdd = mapLeaf.map(c => nodes.find(n => n.name === c.name).mappings).flat().filter(m => inclusions.includes(m.name))
    let conceptData = selectedConcepts.filter(c => !mapLeaf.map(l => l.name).includes(c.name)).map(concept => ({name:concept.name.toString(),type: concept.map ? 'M' : 'S',include: concept.leaf ? 'D' : ''}))
    if (mappingsToAdd.length > 0) mappingData = mappingsToAdd.map(m => ({name:m.name.toString(),type:'M',include:''}))
    conceptData = [...conceptData,...mappingData]
    const obj = {conceptIds:conceptData.map(d => `${d.name}${d.type}${d.include}`).join(','),yearsRange:yearSelection ? yearSelection[0] + ',' + yearSelection[1] : extent[0] + ',' + extent[1],sexStratum:!graphFilter.gender.includes(-1) ? graphFilter.gender : '',ageStratum:!graphFilter.age.includes(-1) ? graphFilter.age.filter(a => a !== -1).join(',') : '',visitStratum:!graphFilter.source.includes(-1) ? graphFilter.source.join(',') : ''}
    const queryString = Object.entries(obj)
      .filter(([key, value]) => value !== '')
      .map(([key, value]) => `${key}=${value}`)
      .join('&')
    console.log('query',queryString)
    return queryString
  } 

  function createInitialTree(data,filterClass,filterLevel,filteredClassList) {
    console.log('create initial tree',data)

    // filter data 
    const subsumesData = data.concept_relationships.filter(d => d.levels !== "Mapped from" && d.levels !== "Maps to")
    const mappingData = data.concept_relationships.filter(d => d.levels === "Mapped from" || d.levels === "Maps to")
    
    // keep highest level root if duplicates (concept set)
    let nodeData = Array.from(
      subsumesData
      .reduce((map, obj) => {
        const existing = map.get(obj.child_concept_id)
        if (!existing || (parseInt(obj.levels.split('-')[0]) > parseInt(existing.levels.split('-')[0]))) {
          map.set(obj.child_concept_id, obj)
        }
        return map
      }, new Map()).values()
    )

    // full poset
    let colors = {}
    let distances = {}
    let positions = {}
    let fullEdges = data.concept_relationships
      .filter(d => d.levels !== "Mapped from" && d.levels !== "Maps to")
      .map(d => d.levels === "-1" ? ({...d,parent_concept_id: d.child_concept_id,child_concept_id: d.parent_concept_id}) : d)
      .map(d => ([d.parent_concept_id.toString(),d.child_concept_id.toString()]))
    if (fullEdges.length > 1) fullEdges = fullEdges.filter(d => d[0] !== d[1])
    const {matrix,nodes} = po.domFromEdges(fullEdges)
    const fullPoset = po.createPoset(matrix,nodes)

    let colorEdges = data.concept_relationships
      .filter(d => d.levels !== "Mapped from" && d.levels !== "Maps to" && d.levels !== '-1')
      .map(d => d.levels === "-1" ? ({...d,parent_concept_id: d.child_concept_id,child_concept_id: d.parent_concept_id}) : d)
      .map(d => ([d.parent_concept_id.toString(),d.child_concept_id.toString()]))
    if (colorEdges.length > 1) colorEdges = colorEdges.filter(d => d[0] !== d[1])
    const obj = po.domFromEdges(colorEdges)
    const colorPoset = po.createPoset(obj.matrix,obj.nodes)

    // coloring 
    colorPoset.enrich().setLayers().color()
    const layers = [...colorPoset.layers]
    const depthScale = d3.scaleLinear(d3.extent(layers.map((l,i)=>i)), [20,70])
    colorPoset.elements.forEach(name => {
      distances[name] = layers.findIndex(i => i.includes(name))
      colors[name] = `hsl(${colorPoset.featureOf(name,'pTheta')},${colorPoset.featureOf(name,'pAlpha')*100}%,${depthScale(distances[name])}%)` 
    })

    // distances
    fullPoset.enrich().setLayers().color()
    const fullLayers = [...fullPoset.layers]
    const fullDepthScale = d3.scaleLinear(d3.extent(fullLayers.map((l,i)=>i)), [20,70])
    fullPoset.elements.forEach(name => {
      distances[name] = fullLayers.findIndex(i => i.includes(name))
      // fallback for nodes the color poset leaves out (e.g. a concept-set root with no descendants,
      // whose only edge is the self-edge that gets filtered out)
      if (!colors[name]) colors[name] = `hsl(${fullPoset.featureOf(name,'pTheta')},${fullPoset.featureOf(name,'pAlpha')*100}%,${fullDepthScale(distances[name])}%)`
    })

    // subspace posets
    const posetArray = []
    const subspaces = po.findSubspaces(po.dominanceScores(fullPoset,0))
    const edgeArray = po.separateSubspaces(subspaces,fullPoset)
    edgeArray.forEach(edges => {
      const {matrix,nodes} = po.domFromEdges(edges)
      const pos = po.createPoset(matrix,nodes)
      pos.enrich()
        .setLayers()
        .feature("lower_bound",(node)=>pos.getLower(node))
        .feature("upper_bound",(node)=>pos.getUpper(node))
        .feature("node_degree",(node,f)=>f.lower_bound.length+f.upper_bound.length)
      linearLayout(pos,edges,nWidth)
      posetArray.push(pos)
    })
    spaceSubspaces(posetArray,nWidth)
    posetArray.forEach(pos => pos.elements.forEach(e => positions[e] = pos.featureOf(e,'x')))

    // create nodes 
    nodeData = nodeData.map(e => ({
      'name': e.child_concept_id, 
      'levels': e.levels,
      'relationship': e.levels,
      'class': e.concept_class_id,
      'distance': distances[e.child_concept_id], 
      'color': colors[e.child_concept_id],
      'x': positions[e.child_concept_id],
      'leaf': !subsumesData.map(d => d.parent_concept_id).includes(e.child_concept_id) ? true : false,
      'pruned':false,
      'parents': fullPoset.getUpper(e.child_concept_id.toString()).map(d => parseInt(d)),
      'children': fullPoset.getLower(e.child_concept_id.toString()).map(d => parseInt(d)),
      'connections': [],
      'record_counts': data.concepts.find(d => d.concept_id === e.child_concept_id).record_counts ? data.concepts.find(d => d.concept_id === e.child_concept_id).record_counts : 0,
      'person_counts': data.concepts.find(d => d.concept_id === e.child_concept_id).person_counts ? data.concepts.find(d => d.concept_id === e.child_concept_id).person_counts : 0,
      'descendant_record_counts': data.concepts.find(d => d.concept_id === e.child_concept_id).descendant_record_counts ? data.concepts.find(d => d.concept_id === e.child_concept_id).descendant_record_counts : 0,
      'descendant_person_counts': data.concepts.find(d => d.concept_id === e.child_concept_id).descendant_person_counts ? data.concepts.find(d => d.concept_id === e.child_concept_id).descendant_person_counts : 0,
      'descendants': [...getAllDescendants(subsumesData,e.child_concept_id,[]),e.child_concept_id],
      'data': {concept: data.concepts.find(d => d.concept_id === e.child_concept_id)}
    }))

    // set cross connections 
    const allNodes = subsumesData
      .filter(d => d.parent_concept_id !== d.child_concept_id)
      .map(d => d.levels === "-1" ? ({
        ...d, 
        parent_concept_id: d.child_concept_id, 
        child_concept_id: d.parent_concept_id
      }) : d)
    const allChildren = allNodes.map(d => d.child_concept_id).filter((e,n,l) => l.indexOf(e) === n)
    let connections = []
    allChildren.forEach(child => allNodes.filter(d => d.child_concept_id === child).length > 1 ? connections.push({child:child,parents:allNodes.filter(d => d.child_concept_id === child).map(d => d.parent_concept_id)}) : null)
    connections = connections.filter(d => d.parents.length > 1)
    setCrossConnections(connections)

    const nodeMap = new Map()
    nodeData.forEach(n => nodeMap.set(n.name, n))

    // set inclusions
    const inclusionList = rootConcepts.map(r => getInclusions(rootConcepts,nodeMap,r,excludeList,descendantsFilter,nodeData.find(n => n.name === r).descendants)).flat()
      .filter(i => nodeData.find(n => n.name === i).levels !== '-1')
      .filter(i => nodeData.find(n => n.name === i).record_counts !== 0)
    setInclusions(inclusionList) 

    // MAPPINGS
    nodeData = nodeData.map(node => {
      let mappings = mappingData
          .filter(d => d.parent_concept_id === node.name)
      mappings = mappings
          .map((e,i) => ({
            'name': e.child_concept_id,
            'direction': e.levels === "Mapped from" ? -1 : 1,
            'distance': node.distance,
            'source': node,
            'color': colors[e.child_concept_id] ? colors[e.child_concept_id] : getMapColor(node.color,i,mappings.length),
            'record_counts': data.concepts.find(c => c.concept_id === e.child_concept_id).record_counts ? data.concepts.find(c => c.concept_id === e.child_concept_id).record_counts : 0,
            'person_counts': data.concepts.find(c => c.concept_id === e.child_concept_id).person_counts ? data.concepts.find(c => c.concept_id === e.child_concept_id).person_counts : 0,
            'descendant_record_counts': data.concepts.find(c => c.concept_id === e.child_concept_id).descendant_record_counts ? data.concepts.find(c => c.concept_id === e.child_concept_id).descendant_record_counts : 0,
            'descendant_person_counts': data.concepts.find(c => c.concept_id === e.child_concept_id).descendant_person_counts ? data.concepts.find(c => c.concept_id === e.child_concept_id).descendant_person_counts : 0,
            'data': {concept: data.concepts.find(c => c.concept_id === e.child_concept_id)}
          }))
      return {
        ...node,
        'leaf': node.descendants.filter(d => d !== node.name).length > 0 && node.leaf ? true : false,
        'included_descendants': node.descendants.filter(e => inclusionList.includes(e)),
        'mappings': mappings.sort((a, b) => b.record_counts - a.record_counts)
      }
    })
    
    // add mapping colors to colorList
    nodeData.forEach(node => {node.mappings.filter(m => !nodeMap.has(m.name)).forEach(map => colors[map.name] = map.color)})
    setColorList(colors)

    // check length of -1 level
    if (nodeData.filter(n => n.levels === '-1').length > 10) {
      const generation = nodeData.filter(n => n.levels === '-1')  
      const names = generation.map(d => d.name)
      const positions = generation.map(d => d.x)
      const cx = (Math.min(...positions) + Math.max(...positions)) / 2
      nodeData = nodeData.map(n => ({...n,collapsed:n.levels === '-1' ? getCollapsedPosition(generation.length,cx,names.indexOf(n.name)) : null}))
    }

    // get links, mappings
    const nodeNames = nodeData.map(d => d.name)
    const linkData = subsumesData.filter(d => d.parent_concept_id !== d.child_concept_id).map(d=>({...d, source: d.levels === "-1" ? nodeData[nodeNames.indexOf(d.child_concept_id)] : nodeData[nodeNames.indexOf(d.parent_concept_id)], target: d.levels === "-1" ? nodeData[nodeNames.indexOf(d.parent_concept_id)] : nodeData[nodeNames.indexOf(d.child_concept_id)]}))
    const mappings = nodeData.map(n => n.mappings).flat()
    // set states
    setPoset(posetArray)
    setSubspaces(posetArray)
    setPruned(false)
    setFullTree({allNodes:[...nodeData,...mappings],nodes:nodeData,mappings:mappings,links:linkData,edges:fullEdges})
    if (!filterClass && !filterLevel) {
      setNodes(nodeData)
      setLinks(linkData)
    } 
    if (filterClass) setClassFilter(filteredClassList)
    if (filterLevel) setLevelFilter(2)
    setLoading(false)
  }

  // filter tree 
  useEffect(() => {
    if (fullTree.nodes) {
      // filter nodes and links
      let filteredNodes = fullTree.nodes
        .filter(d => levelFilter === undefined || d.distance <= levelFilter)
        .filter(d => classFilter.includes('All') ? true : d.class ? classFilter.includes(d.class) : true)

      const filteredNodeNames = new Set(filteredNodes.map(d => d.name))
      let filteredLinks = fullTree.links
        .filter(d => filteredNodeNames.has(d.source.name) && filteredNodeNames.has(d.target.name))

      const nodeNames = filteredNodes.map(d => d.name)
      const stringNames = nodeNames.map(n => n.toString())

      let positions = {}
      let newPosetArray = []
      subspaces.forEach(fullPos => {
        const names = fullPos.elements.filter(e => stringNames.includes(e))
        if (names.length > 0) {
          let newEdges = fullTree.edges.filter(d => names.includes(d[0]) && names.includes(d[1]))
          if (newEdges.length > 1) newEdges = newEdges.filter(d => d[0] !== d[1])
          if (newEdges.length === 0) newEdges = names.map(n => [n, n])
          const includedInEdges = new Set(newEdges.flat())
          if (names.length > includedInEdges.size) {
            const missingNodes = names.filter(n => !includedInEdges.has(n))
            const missingEdges = missingNodes.map(n => [n, n])
            newEdges = [...newEdges, ...missingEdges]
          }
          const { matrix, nodes } = po.domFromEdges(newEdges)
          const newPos = po.createPoset(matrix, nodes)
          newPos.enrich()
            .setLayers()
            .feature("node_degree", (node) => fullPos.featureOf(node, 'node_degree'))
            .print()
          linearLayout(newPos, newEdges, nWidth, fullPos)
          newPos.elements.forEach(e => positions[e] = newPos.featureOf(e, 'x'))
          newPosetArray.push(newPos)
        }
      })
      spaceSubspaces(newPosetArray, nWidth)
      newPosetArray.forEach(pos => pos.elements.forEach(e => positions[e] = pos.featureOf(e, 'x')))

      const maxFilteredDistance = d3.max(filteredNodes.map(n => n.distance))
      const linkSourceNameSet = new Set(filteredLinks.map(d => d.source.name))

      filteredNodes = filteredNodes.map(e => {
        const fullNode = fullTreeNodeMap.get(e.name)
        return {
          ...e,
          leaf: (e.distance === maxFilteredDistance && !linkSourceNameSet.has(e.name)) && e.levels !== '-1',
          pruned: (e.distance === maxFilteredDistance && !linkSourceNameSet.has(e.name)) && e.levels !== '-1',
          parents: fullNode.parents.filter(d => classFilter.includes('All') ? true : classFilter.includes(fullTreeNodeMap.get(d).class)),
          children: fullNode.children.filter(d => classFilter.includes('All') ? true : classFilter.includes(fullTreeNodeMap.get(d).class)),
          descendants: fullNode.descendants.filter(d => classFilter.includes('All') ? true : classFilter.includes(fullTreeNodeMap.get(d).class)),
          x: positions[e.name]
        }
      })
      const openRoots = relationship.includes('mappings') ? filteredNodes.filter(n => n.mappings.length > 0).map(n => n.name) : mapRoot
      if (relationship.includes('mappings')) setMapRoot(openRoots)
      filteredNodes = spreadForOpenMappings(filteredNodes, openRoots, nWidth)

      // inclusions — dedupe via Set, use maps instead of repeated find
      const filteredNodeMap = new Map(filteredNodes.map(n => [n.name, n]))
      const mappingsMap = relationship.includes('mappings') ? new Map(fullTree.mappings.map(n => [n.name, n])) : null

      const newInclusions = [...new Set(
        rootConcepts.flatMap(r => {
          const fn = filteredNodeMap.get(r)
          if (fn) return getInclusions(rootConcepts, fullTreeNodeMap, r, excludeList, descendantsFilter, fn.descendants)
          const fullNode = fullTreeNodeMap.get(r)
          const descs = fullNode.descendants.filter(d => classFilter.includes('All') ? true : classFilter.includes(fullTreeNodeMap.get(d).class))
          return getInclusions(rootConcepts, fullTreeNodeMap, r, excludeList, descendantsFilter, descs)
        })
      )]
        .filter(i => {
          const n = fullTreeNodeMap.get(i)
          return n.levels !== '-1' && n.levels
        })
        .flatMap(i => relationship.includes('mappings') ? fullTreeNodeMap.get(i).mappings.map(m => m.name) : i)
        .filter(i => relationship.includes('mappings') ? mappingsMap.get(i).record_counts !== 0 : fullTreeNodeMap.get(i).record_counts !== 0)

      const newInclusionsSet = new Set(newInclusions)

      // update nodes based on inclusions — map instead of find, Set instead of includes
      filteredNodes = filteredNodes.map(e => ({
        ...e,
        // Set: a mapping shared by several descendants is only counted once
        included_descendants: [...new Set([
          ...e.descendants.filter(d => newInclusionsSet.has(d)),
          ...e.descendants.flatMap(d => fullTreeNodeMap.get(d).mappings.map(m => m.name)).filter(d => newInclusionsSet.has(d))
        ])]
      }))

      filteredNodes = filteredNodes.map(e => {
        let recordSum = 0, personSum = 0
        e.included_descendants.forEach(name => {
          const node = allNodesMap.get(name)
          if (node) {
            recordSum += node.record_counts
            personSum += node.person_counts
          }
        })
        const mappingNameSet = new Set(e.mappings.map(m => m.name))
        return {
          ...e,
          descendant_record_counts: recordSum,
          descendant_person_counts: personSum,
          leaf: e.included_descendants.filter(d => d !== e.name && !mappingNameSet.has(d)).length > 0 && e.leaf,
          pruned: e.pruned && e.children.length > 0
        }
      })

      // update connections
      const filteredNodeMap2 = new Map(filteredNodes.map(n => [n.name, n]))
      let filteredConnections = crossConnections
        .filter(c => !filteredNodeNames.has(c.child))
        .filter(c => classFilter.includes('All') ? true : classFilter.includes(fullTreeNodeMap.get(c.child).class))
        .map(d => ({
          ...d,
          parents: d.parents.filter(p => filteredNodeMap2.get(p)?.leaf)
        }))
      filteredConnections = filteredConnections.filter(d => d.parents.length > 1)

      // update nodes and links
      filteredNodes = filteredNodes.map(d => ({
        ...d,
        connections: filteredConnections.filter(c => c.parents.includes(d.name)).map(e => ({ ...e, source: d.name, x: d.x, mid: getMidX(e.parents, filteredNodes) })),
        mappings: d.mappings.map(m => ({ ...m, source: d }))
      }))

       // check length of -1 level
      if (filteredNodes.filter(n => n.levels === '-1').length > 10) {
        const generation = filteredNodes.filter(n => n.levels === '-1')  
        const names = generation.map(d => d.name)
        const positions = generation.map(d => d.x)
        const cx = (Math.min(...positions) + Math.max(...positions)) / 2
        filteredNodes = filteredNodes.map(n => ({...n,collapsed:n.levels === '-1' ? getCollapsedPosition(generation.length,cx,names.indexOf(n.name)) : null}))
      }

      const finalNodeMap = new Map(filteredNodes.map(n => [n.name, n]))
      filteredLinks = filteredLinks.map(d => ({
        ...d,
        source: finalNodeMap.get(d.source.name),
        target: finalNodeMap.get(d.target.name)
      }))

      // pruned
      let isPruned = false
      filteredNodes.filter(d => d.leaf).forEach(d => { if (d.children.length > 0) isPruned = true })

      // set states
      setInclusions(newInclusions)
      setPoset(newPosetArray)
      setPruned(isPruned)
      setNodes(filteredNodes)
      setLinks(filteredLinks)
      if (initialPrune) { setTimeout(() => { setInitialPrune(false) }, 1000) }
    }
  }, [classFilter, levelFilter])

  // on page load
  useEffect(()=>{
    console.log('start app')
    // const params = new URLSearchParams(window.location.search)
    setLoaded(true)
    loadNews()
    moveSlider(0,0,'relationship')
    moveSlider(0,0,'view')
    moveSlider(0,0,'counts')
    fetch(`${API_BASE_URL}/getVisitTypeNames`)
      .then(res=> res.json())
      .then(data=>{
        setVisitTypeNames(data.map(normalizeVisitTypeName).filter(d => Number.isFinite(d.visitGroupConceptId)))
      })
    fetch(`${API_BASE_URL}/getAPIInfo`)
      .then(res=> res.json())
      .then(data=>{
        setApiInfo(data)
      })
    loadSearchData()
  }, [])

  // search data (concept list + index); on failure the landing page shows an error with a retry button
  function loadSearchData() {
    setSearchError(false)
    fetch(`${API_BASE_URL}/getListOfConcepts`)
      .then(res => {
        if (!res.ok) throw new Error(`getListOfConcepts: ${res.status}`)
        return res.json()
      })
      .then(data=>{
        if (!Array.isArray(data) || data.length === 0) throw new Error('getListOfConcepts: no concepts')
        console.log('search data',data)
        const vocabList = [
          ...new Set(
            data
              .map(d => d.vocabulary_id)
              .filter(d => d !== undefined)
          )
        ]
        const indexedData = data.map((d, index) => ({
          ...d,
          _index: index,
          _name: d.concept_name.toLowerCase(),
          _id: String(d.concept_id),
          _code: String(d.concept_code).toUpperCase()
        }))
        const index = buildSearchIndex(indexedData)
        setConceptList(indexedData)
        setSearchIndex(index)
        setAllVocabularies(vocabList)
      })
      .catch(err => {
        console.error('search data failed to load', err)
        setSearchError(true)
      })
  }

  // on root load
  useEffect(()=>{
    let cleanup = () => {}
    // clear any previous 'Concept not found' overlay: it covers the whole screen until hidden
    d3.select('#error-message').style('display','none')
    setMissingConcepts([])
    setLoading(true)
    moveSlider(0,0,'relationship')
    moveSlider(0,0,'view')
    moveSlider(0,0,'counts')
    moveSlider(0,0,'viz')
    if (!root) {
      setLoading(false)
    } else {
      fetchedRef.current = true
      // cancel this set's requests if the set changes before they finish (e.g. concepts added quickly),
      // so a late response for an older set can't overwrite the newer one
      const controller = new AbortController()
      const { signal } = controller
      const isAbort = err => err.name === 'AbortError' || signal.aborted
      cleanup = () => controller.abort()
      const rootArray = rootEntries.map(e => e.id)
      setRootConcepts(rootArray)
      // set expression from the URL suffixes (plain id: descendants on, exclude off)
      setDescendantsFilter(rootEntries.filter(e => !e.descendants).map(e => e.id))
      setExcludeList(rootEntries.filter(e => e.exclude).map(e => e.id))
      // fetch one endpoint for every root concept; a 400 means the concept isn't in the data
      const fetchAll = endpoint => Promise.all(rootArray.map(r =>
        fetch(`${API_BASE_URL}/${endpoint}?conceptId=${r}`, { signal })
          .then(res => {
            if (res.status === 400) return { id: r, missing: true }
            if (!res.ok) throw new Error(`HTTP ${res.status} for conceptId ${r}`)
            return res.json().then(data => ({ id: r, data }))
          })
      ))
      // some concepts missing: show the missing-concepts panel instead of loading a partial set
      const handleMissing = results => {
        const missing = results.filter(x => x.missing).map(x => x.id)
        if (missing.length === 0) return false
        console.error('Concepts not found:', missing)
        controller.abort()   // the other request group belongs to a set that won't be shown
        setMissingConcepts(missing)
        setLoading(false)
        setGraphLoading(false)
        return true
      }
      const handleError = err => {
        if (isAbort(err)) return
        setLoading(false)
        setGraphLoading(false)
        console.error("Fetch failed:", err.message)
        d3.select('#error-message').style('display','flex')
      }
      // concept relationships
      fetchAll('getConceptRelationships')
        .then(results => {
          if (signal.aborted || handleMissing(results)) return
          const data = results.map(x => x.data)
          console.log('tree data received',data)
          setTreeDataArray(data)
          setLoading(false)
        })
        .catch(handleError)
      // code counts
      fetchAll('getCodeCountsStratified')
        .then(results => {
          if (signal.aborted || handleMissing(results)) return
          const data = results.map(x => x.data)
          console.log('counts data received',data)
          setCountsDataArray(data)
          setGraphLoading(false)
        })
        .catch(handleError)
    }
    return () => cleanup()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[rootKey])

  // keep the URL's set-expression suffixes in step with the sidebar toggles (replace: toggles don't add history entries)
  useEffect(()=>{
    // wait until the loaded set is this URL's set (on first render the lists are still empty)
    if (rootEntries.length === 0 || rootConcepts?.join(',') !== rootKey) return
    const eSet = new Set(excludeList), dSet = new Set(descendantsFilter)
    const path = entriesToPath(rootEntries.map(e => ({ id: e.id, exclude: eSet.has(e.id), descendants: !dSet.has(e.id) })))
    if (path !== location.pathname) navigate(path, { replace: true })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[excludeList, descendantsFilter])

  useEffect(()=>{if(treeDataArray && !countsDataArray && !loading && nodes.length > 0) setGraphLoading(true)},[loading])

  // on tree data load
  useEffect(()=>{
    if (treeDataArray && treeDataArray.length > 0) {
      let mergedTreeData = treeDataArray[0]
      // concept set, merge data
      if (treeDataArray.length > 1) {
        let toHide = []
        rootConcepts.forEach((root,i) => treeDataArray.forEach((data,index) => {
          // not its own data
          if (i !== index) {
            // is included in child_concept_id not as -1 parent
            const filteredRelationships = data.concept_relationships.filter(c => c.levels !== 'Mapped from' && c.levels !== "Maps to" && c.levels !== "-1" && c.levels !== '0')
            if (filteredRelationships.map(d => d.child_concept_id).includes(root)) {
              // add its -1 parents to this array and add its root index to remove list
              const parentRelationships = treeDataArray[i].concept_relationships.filter(c => c.levels === '-1' && !rootConcepts.includes(c.child_concept_id))
              const parentConcepts = treeDataArray[i].concepts.filter(c => parentRelationships.map(d => d.child_concept_id).includes(c.concept_id))
              treeDataArray[index].concept_relationships.push(...parentRelationships)
              treeDataArray[index].concepts.push(...parentConcepts)
              toHide.push(i)
            }
          }
        }))
        let filteredData = treeDataArray
        if (toHide.length > 0) filteredData = treeDataArray.filter((data,i) => !toHide.includes(i))
        mergedTreeData.concept_relationships = filteredData.map(d => d.concept_relationships).flat()
        mergedTreeData.concepts = filteredData.map(d => d.concepts).flat().filter((e, i, a) => a.findIndex(x => deepEqual(x, e)) === i)
      }
      if (mergedTreeData.concepts.filter(c => rootConcepts.includes(c.concept_id)).filter(c => c.domain_id === 'Measurement').length === rootConcepts.length) setIsMeasurement(true)
      else setIsMeasurement(false)
      setTreeData(mergedTreeData)
      setRelationship('descendants')
      setCountType('record')
      setView('set')
      setOpenFilters(true)
      setHovered([])
      setNodes([])
      setLinks([])
      setVisible(false)
      setShowConfirmation(false)
      setGraphFilter({gender:[-1],age:[-1],source:[-1]})
      // setLevelFilter()
      d3.select("#graph-section").style('width', "60vw")
      if (d3.select('#suggestions-container').style('visibility') === 'hidden') setRefresh(true)
      let filterClass = false
      let classList = mergedTreeData.concept_relationships.filter(d => d.levels !== "Mapped from" && d.levels !== "Maps to").map(d => d.concept_class_id).filter((e,n,l) => l.indexOf(e) === n).filter(d => d !== undefined)
      const thisClass = mergedTreeData.concepts.filter(d => rootConcepts.includes(d.concept_id)).map(d => d.concept_class_id).filter((e,n,l) => l.indexOf(e) === n).filter(d => d !== undefined)
      let filteredClassList = []
      setFullClassList(classList)
      if ((!thisClass.includes('Ingredient') && !thisClass.includes('Clinical Drug Comp')) && (classList.includes('Ingredient') || classList.includes('Clinical Drug Comp'))) {
        filteredClassList = classList.filter(d => d !== 'Ingredient' && d !== 'Clinical Drug Comp') 
        setRemovedClasses(classList.filter(d => d === "Ingredient" || d === 'Clinical Drug Comp'))
        filterClass = true
      } 
      // if (classList.length === 1) setClassFilter(classList)
      // else setClassFilter(['All'])
      let filterLevel = false
      if (mergedTreeData.concepts.length > 900) filterLevel = true
      const initialPrune = filterLevel || filterClass ? true : false
      setInitialPrune(initialPrune)
      createInitialTree(mergedTreeData,filterClass,filterLevel,filteredClassList)
    }
  },[treeDataArray])

  // on counts data load 
  useEffect(() => {
    if (countsDataArray && countsDataArray.length > 0) {
      let mergedCountsData = countsDataArray[0]
      // concept set, merge data
      if (countsDataArray.length > 1) mergedCountsData = countsDataArray.flat()
      setCountsData(mergedCountsData)
    }
  },[countsDataArray])

  // set record root line on initial data load
  useEffect(()=>{
    if (countsData && fullTree.nodes) {
      // when a concept is added to a loaded set, the new counts can arrive before the new tree is built:
      // wait until the tree holds every root (this effect runs again on the fullTree change)
      const treeNodeMap = new Map(fullTree.nodes.map(n => [n.name, n]))
      if (!rootConcepts.every(r => treeNodeMap.has(r))) return
      console.log('create initial graph',countsData)

      // root line
      let rootDescendants = []
      rootConcepts.forEach(root => rootDescendants.push(...treeNodeMap.get(root).descendants))
      rootDescendants = rootDescendants.filter((e,n,l) => l.indexOf(e) === n).filter(d => treeNodeMap.get(d).record_counts !== 0)
      const data = countsData.filter(e => rootDescendants.includes(e.concept_id))
      const rootExtentData = d3.extent(data.map(d => d.calendar_year))
      let rootLineData = d3.flatRollup(
        data,
        v => d3.sum(v, d => d.node_record_counts),
        d => d.calendar_year
      ).sort((a, b) => a[0] - b[0])
      setRootLine(rootLineData)
      setRootExtent(rootExtentData) 
    }
  },[countsData,fullTree])

  // total descendant record counts per year for some of the roots (used by the split record counts view:
  // each panel's total line covers only its own roots; descendants shared between them are counted once)
  function rootLineFor(roots) {
    if (!countsData || !fullTree.nodes) return []
    const treeNodeMap = new Map(fullTree.nodes.map(n => [n.name, n]))
    const desc = new Set()
    roots.forEach(r => (treeNodeMap.get(r)?.descendants || [r]).forEach(d => desc.add(d)))
    const data = countsData.filter(e => desc.has(e.concept_id) && treeNodeMap.get(e.concept_id)?.record_counts !== 0)
    return d3.flatRollup(data, v => d3.sum(v, d => d.node_record_counts), d => d.calendar_year).sort((a, b) => a[0] - b[0])
  }

  // set selected concepts on initial data load and when nodes change
  useEffect(()=> {
    if (countsData && nodes) {
      // selected concepts 
      let orderedNodes = nodes
      // if (subspaces.length > 1) {

      // }
      // console.log('subspaces',subspaces)
      const selectedNodes = orderedNodes
        .filter(d => !d.leaf ? inclusions.includes(d.name) : d)
        .map(d => ({
          name: d.name, 
          leaf: d.leaf ? d.leaf : false, 
          map: !d.data.concept.standard_concept ? true : false,
          distance: d.distance ? d.distance : d.source.distance, 
          data: {code_counts: d.leaf ? [] : countsData.filter(c => d.name === c.concept_id), descendant_code_counts: !d.leaf ? [] : relationship === 'descendants' ? countsData.filter(c => d.descendants.filter(d => inclusions.includes(d)).includes(c.concept_id)) : countsData.filter(c => d.descendants.map(name => fullTree.nodes.find(n => n.name === name).mappings.map(m => m.name)).flat().filter(d => inclusions.includes(d)).includes(c.concept_id))}
        }))
      const mapSelections = orderedNodes.map(d => d.mappings).flat()
          .filter(m => !fullTreeNodeMap.has(m.name))
          .filter(d => inclusions.includes(d.name) && !nodes.find(n => n.name === d.source.name).leaf)
          .map(d => ({
              name: d.name, 
              leaf: false, 
              map: !d.data.concept.standard_concept ? true : false,
              distance: d.source.distance, 
              data: {code_counts:countsData.filter(c => d.name === c.concept_id),descendant_code_counts:[]}
          }))
      const selections = [...selectedNodes,...mapSelections]
      selections.sort((a,b) => d3.ascending(a.distance, b.distance))
      setSelectedConcepts(selections) 
    }
  },[countsData,nodes])
  
  // person filters
  useEffect(() => {
    if (!selectedConcepts || selectedConcepts.length > personMax || !extent || countType === 'record' || countType === 'measurement') return
    let callName = 'getPersonCountsFilters'
    if (countType === 'incidence') callName = 'getPersonCountsIncidenceFilters'
    const controller = new AbortController()
    const timeout = setTimeout(() => {
      const queryString = getFilterQueryString()
      if (queryString.includes('conceptIds')) {
        fetch(`${API_BASE_URL}/${callName}?${queryString}`, { signal: controller.signal })
          .then(res => { if (!res.ok) throw new Error(`HTTP ${res.status} for filter data`); return res.json() })
          .then(data => { console.log('person filters received', data); setPersonFilterData(data) })
          .catch(err => {
            if (err.name === 'AbortError') return
            console.error('Fetch failed:', err.message)
            d3.select('#error-message').style('display', 'flex')
          })  
      } else setPersonFilterData([])
    }, 300)
    return () => { clearTimeout(timeout); controller.abort() }
  }, [selectedConcepts, countType, yearSelection])

  // person filters, cross-filtered: the same counts with the sex / age / visit selections applied (none on: not needed)
  useEffect(() => {
    const anyFilter = !graphFilter.gender.includes(-1) || !graphFilter.age.includes(-1) || !graphFilter.source.includes(-1)
    if (!anyFilter) { setPersonCrossData(null); return }
    if (!selectedConcepts || selectedConcepts.length > personMax || !extent || countType === 'record' || countType === 'measurement') return
    const callName = countType === 'incidence' ? 'getPersonCountsIncidenceFilters' : 'getPersonCountsFilters'
    const controller = new AbortController()
    const timeout = setTimeout(() => {
      const queryString = getFilterQueryString(true)
      if (!queryString.includes('conceptIds')) return
      fetch(`${API_BASE_URL}/${callName}?${queryString}`, { signal: controller.signal })
        .then(res => { if (!res.ok) throw new Error(`HTTP ${res.status} for cross-filter data`); return res.json() })
        .then(data => setPersonCrossData(data))
        .catch(err => {
          if (err.name === 'AbortError') return
          console.error('Fetch failed:', err.message)
        })
    }, 300)
    return () => { clearTimeout(timeout); controller.abort() }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedConcepts, countType, yearSelection, graphFilter])

  // upset / prevalence / incidence / lab values
  useEffect(() => {
    if (countType === 'person') {
      if (!selectedConcepts || selectedConcepts.length > personMax || !extent) return
          const controller = new AbortController()
          const fetchTimeout = setTimeout(() => {
            const loadingTimeout = setTimeout(() => {
              setGraphLoading(true)
            }, 500)
            const queryString = getQueryString()
            if (queryString.includes('conceptIds')) {
              fetch(`${API_BASE_URL}/getPersonCountsUpset?${queryString}`)
                  .then(res => { if (!res.ok) throw new Error(`HTTP ${res.status} for person data`); return res.json() })
                  .then(data => { 
                    console.log('person data received', data)
                    setPersonData(data) 
                    setGraphLoading(false)
                    clearTimeout(loadingTimeout)
                  })
                  .catch(err => {
                    if (err.name === 'AbortError') return
                    console.error('Fetch failed:', err.message)
                    d3.select('#error-message').style('display', 'flex')
                    setGraphLoading(false)
                    clearTimeout(loadingTimeout)
                  }) 
            } else {
              setPersonData([])
              setGraphLoading(false)
              clearTimeout(loadingTimeout)
            }
          }, 300)

        return () => {
          clearTimeout(fetchTimeout)
          controller.abort()
      }
    }
    if (countType === 'prevalence') {
      if (!selectedConcepts || !extent) return
          const controller = new AbortController()
          const fetchTimeout = setTimeout(() => {
            const loadingTimeout = setTimeout(() => {
              setGraphLoading(true)
            }, 500)
            const queryString = getQueryString()
            if (queryString.includes('conceptIds')) {
              fetch(`${API_BASE_URL}/getPersonCountsPrevalence?${queryString}`)
                  .then(res => { if (!res.ok) throw new Error(`HTTP ${res.status} for prevalence data`); return res.json() })
                  .then(data => { 
                    console.log('prevalence data received', data)
                    setPrevalenceData(data) 
                    setGraphLoading(false)
                    clearTimeout(loadingTimeout)
                  })
                  .catch(err => {
                    if (err.name === 'AbortError') return
                    console.error('Fetch failed:', err.message)
                    d3.select('#error-message').style('display', 'flex')
                    setGraphLoading(false)
                    clearTimeout(loadingTimeout)
                  }) 
            } else {
              setPrevalenceData([])
              setGraphLoading(false)
              clearTimeout(loadingTimeout)
            }
          }, 300)

        return () => {
          clearTimeout(fetchTimeout)
          controller.abort()
      }
    }
    if (countType === 'incidence') {
      if (!selectedConcepts || !extent) return
          const controller = new AbortController()
          const fetchTimeout = setTimeout(() => {
            const loadingTimeout = setTimeout(() => {
              setGraphLoading(true)
            }, 500)
            const queryString = getQueryString()
            if (queryString.includes('conceptIds')) {
              fetch(`${API_BASE_URL}/getPersonCountsIncidence?${queryString}`)
                  .then(res => { if (!res.ok) throw new Error(`HTTP ${res.status} for incidence data`); return res.json() })
                  .then(data => { 
                    console.log('incidence data received', data)
                    setIncidenceData(data) 
                    setGraphLoading(false)
                    clearTimeout(loadingTimeout)
                  })
                  .catch(err => {
                    if (err.name === 'AbortError') return
                    console.error('Fetch failed:', err.message)
                    d3.select('#error-message').style('display', 'flex')
                    setGraphLoading(false)
                    clearTimeout(loadingTimeout)
                  }) 
            } else {
              setIncidenceData([])
              setGraphLoading(false)
              clearTimeout(loadingTimeout)
            }
          }, 300)

        return () => {
          clearTimeout(fetchTimeout)
          controller.abort()
      }
    }
    if (countType === 'measurement') {
      if (!selectedConcepts || !extent) return
      if (!selectedConcepts || !extent) return
          const controller = new AbortController()
          const fetchTimeout = setTimeout(() => {
            const loadingTimeout = setTimeout(() => {
              setGraphLoading(true)
            }, 500)
            const queryString = getQueryString()
            if (queryString.includes('conceptIds')) {
              fetch(`${API_BASE_URL}/getMeasurementValueHistogram?${queryString}`)
                  .then(res => { if (!res.ok) throw new Error(`HTTP ${res.status} for measurement data`); return res.json() })
                  .then(data => { 
                    console.log('measurement data received', data)
                    setMeasurementData(data) 
                    setGraphLoading(false)
                    clearTimeout(loadingTimeout)
                  })
                  .catch(err => {
                    if (err.name === 'AbortError') return
                    console.error('Fetch failed:', err.message)
                    d3.select('#error-message').style('display', 'flex')
                    setGraphLoading(false)
                    clearTimeout(loadingTimeout)
                  }) 
            } else {
              setMeasurementData([])
              setGraphLoading(false)
              clearTimeout(loadingTimeout)
            }
          }, 300)

        return () => {
          clearTimeout(fetchTimeout)
          controller.abort()
      }
    }
  }, [selectedConcepts, graphFilter, yearSelection, countType])

  useEffect(()=>{
    setStackOrder('hierarchy')
    if (countType === 'person') {
      if (selectedConcepts.length > personMax) {
        prunePersonCounts()
      }
      else setMaxPersonLevel()
    }
  },[countType])

  // reload the set without the concepts the API couldn't find
  function loadWithoutMissing() {
    const remaining = rootEntries.filter(e => !missingConcepts.includes(e.id))
    navigate(remaining.length > 0 ? entriesToPath(remaining) : '/')
  }

  useEffect(()=>{
    if (yearSelection) {
      setExtent(yearSelection)
    }
  },[yearSelection])

  return ( loaded ?
    <div className = "App">
      {/* <div id = "overlayBlock"></div> */}
      <Header
        color = {color}
        root = {root}
        // getCounts = {getCounts}
        conceptList = {conceptList}
        // filteredList = {filteredList}
        searchIndex = {searchIndex}
        // setFilteredList = {setFilteredList}
        listIndexes = {listIndexes}
        apiInfo = {apiInfo}
        version = {version}
        allVocabularies = {allVocabularies}
        searchFilter = {searchFilter}
        setSearchFilter = {setSearchFilter}
        refresh = {refresh}
        setRefresh = {setRefresh}
        setLoading = {setLoading}
        loading = {loading}
        API_BASE_URL = {API_BASE_URL}
        expandedSearch = {expandedSearch}
        setExpandedSearch = {setExpandedSearch}
        moveSlider = {moveSlider}
        relationship = {relationship}
        setRelationship = {setRelationship}
        countType = {countType}
        setCountType = {setCountType}
        updateInclusions = {updateInclusions}
        nodes = {nodes}
        isMeasurement = {isMeasurement}
        missingConcepts = {missingConcepts}
      />
      {/* landing page: only the loader until the search data is in (the header keeps the search hidden meanwhile) */}
      {(searchLoading || loading || initialPrune) && <div className = "loading" style={{ fontSize: '20px' }}>
        {/* the white overlay covers the page at once; the spinner and text only appear after LOADER_DELAY */}
        <LoadingSpinner textId = "loading-text" text = {searchLoading ? 'Search loading' : 'Loading visualization'} />
      </div>}
      {!root && searchError && <div className = "loading" id = "search-error">
        <p id = "loading-text">Search could not be loaded</p>
        <button className = "btn mainBtn highlight accentBtn" id = "search-retry-btn" onClick = {loadSearchData}>Try again</button>
      </div>}
      <div style = {{display: 'none'}} id = "error-message">Concept not found</div>
      {root && missingConcepts.length > 0 && (() => {
        const ids = rootEntries.map(e => e.id)
        const allMissing = ids.every(id => missingConcepts.includes(id))
        return <div className = "loading" id = "missing-overlay">
          <div id = "missing-panel">
            <h2>{allMissing ? (ids.length > 1 ? 'These concepts cannot be found' : 'This concept cannot be found') : 'Some concepts in this set cannot be found'}</h2>
            <div id = "missing-chips">
              {ids.map(id => {
                const missing = missingConcepts.includes(Number(id))
                const info = conceptList.find(c => c.concept_id === Number(id))
                return <div key = {id} className = {`set-chip ${missing ? 'missing-chip' : ''}`}>
                  {info
                    ? <div className = "set-chip-main">
                        <span className = "label-text selectedText">{info.concept_name}</span>
                        <span className = "label-code num">{info.concept_code}</span>
                        <span className = "label-vocab">{info.vocabulary_id}</span>
                      </div>
                    : <div className = "set-chip-main"><span className = "label-text selectedText">Concept Id <span className = "num">{id}</span></span></div>}
                </div>
              })}
            </div>
            <button className = "btn mainBtn" id = "missing-load-btn" onClick = {loadWithoutMissing}>
              {allMissing ? 'Back to search' : `Load without missing concept${missingConcepts.length > 1 ? 's' : ''}`}
            </button>
          </div>
        </div>
      })()}
      <div id = "content" style={{ visibility: loading ? 'hidden' : 'visible'}}>
        <Routes>
          <Route path="/" element={<Navigate to="/" replace />} />
          <Route path="/:urlCode" element={
            <Visualization
              color = {color}
              generateColor = {generateColor}
              // getCounts = {getCounts}
              selectedConcepts = {selectedConcepts}
              setSelectedConcepts = {setSelectedConcepts}
              rootConcepts = {rootConcepts} 
              graphFilter = {graphFilter}
              setGraphFilter = {setGraphFilter}
              extent = {extent}
              setExtent = {setExtent}
              yearSelection = {yearSelection}
              setYearSelection = {setYearSelection}
              stackData = {stackData}
              // conceptNames = {conceptNames}
              view = {view}
              setView = {setView}
              mapRoot = {mapRoot}
              setMapRoot = {setMapRoot}
              nodes = {nodes}
              links = {links}
              setNodes = {setNodes}
              setLinks = {setLinks}
              zoomedNodes = {zoomedNodes}
              zoomedLinks = {zoomedLinks}
              setZoomedNodes = {setZoomedNodes}
              setZoomedLinks = {setZoomedLinks}
              rootLine = {rootLine}
              rootLineFor = {rootLineFor}
              relationship = {relationship}
              setRelationship = {setRelationship}
              levelFilter = {levelFilter}
              setLevelFilter = {setLevelFilter}
              maxLevel = {maxLevel}
              fullTreeMax = {fullTreeMax}
              allClasses = {allClasses}
              classFilter = {classFilter}
              setClassFilter = {setClassFilter}
              openFilters = {openFilters}
              setOpenFilters = {setOpenFilters}
              pruned = {pruned}
              setPruned = {setPruned}
              // ageData = {ageData}
              // genderData = {genderData}
              // sourceData = {sourceData}
              filterData = {filterData}
              maxGender = {maxGender}
              setLoading = {setLoading}
              poset = {poset}
              setPoset = {setPoset}
              subsumesData = {subsumesData}
              setsubsumesData = {setsubsumesData}
              fullTree = {fullTree}
              crossConnections = {crossConnections}
              rootExtent = {rootExtent}
              filteredCounts = {filteredCounts}
              drawingComplete = {drawingComplete}
              setDrawingComplete = {setDrawingComplete}
              initialPrune = {initialPrune}
              setInitialPrune = {setInitialPrune}
              visible = {visible}
              setVisible = {setVisible}
              removedClasses = {removedClasses}
              setRemovedClasses = {setRemovedClasses}
              hovered = {hovered}
              setHovered = {setHovered}
              colorList = {colorList}
              fullClassList = {fullClassList}
              descendantsFilter = {descendantsFilter}
              setDescendantsFilter = {setDescendantsFilter}
              excludeList = {excludeList}
              setExcludeList = {setExcludeList}
              annotations = {annotations}
              inclusions = {inclusions}
              setInclusions = {setInclusions}
              getAllDescendants = {getAllDescendants}
              linearLayout = {linearLayout}
              getInclusions = {getInclusions}
              edges = {edges}
              setEdges = {setEdges}
              // maxDistance = {maxDistance}
              // setMaxDistance = {setMaxDistance}
              subspaces = {subspaces}
              spaceSubspaces = {spaceSubspaces}
              visitTypeNames = {visitTypeNames}
              nWidth = {nWidth}
              countType = {countType}
              setCountType = {setCountType}
              moveSlider = {moveSlider}
              updateConcepts = {updateConcepts}
              updateWidth = {updateWidth}
              getMidX = {getMidX}
              showConfirmation = {showConfirmation}
              setShowConfirmation = {setShowConfirmation}
              setRootLine = {setRootLine}
              setRootExtent = {setRootExtent}
              getConceptInfo = {getConceptInfo}
              personData = {personData}
              maxPersonLevel = {maxPersonLevel}
              personFilterData = {personFilterData}
              allNodesMap = {allNodesMap}
              fullTreeNodeMap = {fullTreeNodeMap}
              graphLoading = {graphLoading}
              personVizType = {personVizType}
              setPersonVizType = {setPersonVizType}
              measurementData = {measurementData}
              prevalenceData = {prevalenceData}
              incidenceData = {incidenceData}
              resetRef = {resetRef}
              drawnGroup = {drawnGroup}
              selectedConceptMap = {selectedConceptMap}
              stackOrder = {stackOrder}
              setStackOrder = {setStackOrder}
            />      
          } />
        </Routes>
      </div>  
    </div> : null
  )
}

export default App;
