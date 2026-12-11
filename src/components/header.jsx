import React, { useRef, useEffect, useLayoutEffect, useMemo, useState} from 'react';
import { useNavigate } from 'react-router-dom';
import finngen from '../img/finnGen_logo_full.svg'
// import finngenMark from '../img/finnGen_logo.svg'   // landing logo, commented out below
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faSearch } from '@fortawesome/free-solid-svg-icons'
import { faFilter } from '@fortawesome/free-solid-svg-icons'
import { faX, faSliders } from '@fortawesome/free-solid-svg-icons'
import { faCaretDown, faCaretUp } from '@fortawesome/free-solid-svg-icons'
import * as d3 from "d3";
import { InfoIcon } from './infoIcon'

function Header (props) {
    const color = props.color
    const root = props.root 
    // const getCounts = props.getCounts
    // const setRoot = props.setRoot
    const inputRef = useRef(null)
    // const reset = props.reset
    const conceptList = props.conceptList
    // const filteredList = props.filteredList
    const searchIndex = props.searchIndex
    // const setFilteredList = props.setFilteredList
    const apiInfo = props.apiInfo
    // const searchIsLoaded = props.searchIsLoaded
    const version = props.version
    const commitSha = process.env.REACT_APP_COMMIT_SHA || 'unknown'
    const allVocabularies = props.allVocabularies
    const searchFilter = props.searchFilter
    const setSearchFilter = props.setSearchFilter
    // const isConceptSet = props.isConceptSet
    // const setIsConceptSet = props.setIsConceptSet
    const refresh = props.refresh
    const setRefresh = props.setRefresh
    const setExpression = props.setExpression
    const setLoading = props.setLoading
    const loading = props.loading
    const API_BASE_URL = props.API_BASE_URL
    const expandedSearch = props.expandedSearch
    const setExpandedSearch = props.setExpandedSearch
    const moveSlider = props.moveSlider
    const countType = props.countType
    const setCountType = props.setCountType
    const relationship = props.relationship
    const setRelationship = props.setRelationship
    const updateInclusions = props.updateInclusions
    const nodes = props.nodes
    const isMeasurement = props.isMeasurement
    const missingConcepts = props.missingConcepts || []
    const codes = conceptList.map(d => d.concept_id.toString())
    const names = conceptList.map(d => d.concept_name.toLowerCase())
    const [searchResults,setSearchResults] = useState([])
    // matches: every result for the current query (vocab-filtered, sorted); only the first `resultLimit` are rendered
    const RESULT_BATCH = 50
    const [matches, setMatches] = useState([])
    const [resultLimit, setResultLimit] = useState(RESULT_BATCH)
    const suggestions = useMemo(() => matches.slice(0, resultLimit), [matches, resultLimit])
    const [query, setQuery] = useState('')                  // text in the box (shows the clear button)
    const [searchedQuery, setSearchedQuery] = useState('')  // query the current results are for
    const [activeIndex, setActiveIndex] = useState(-1)      // keyboard-highlighted result
    const [prevSearch,setPrevSearch] = useState()
    const [showFilter, setShowFilter] = useState(false)
    const [jsonInput, setJsonInput] = useState("")
    const [text,setText] = useState('')
    const navigate = useNavigate()
    const fileInputRef = useRef(null);

    // LANDING: no root yet -> the search sits in the middle of the page
    // STAGING (landing and header): clicking a result stages it as a chip; a button then loads / adds the staged concepts
    const landing = !root
    const [pendingConcepts, setPendingConcepts] = useState([])
    const [chipsHeight, setChipsHeight] = useState(0)
    const chipsRef = useRef(null)
    const chipsListRef = useRef(null)
    const [chipsFade, setChipsFade] = useState(false)   // more chips below the visible rows
    function updateChipsFade() {
        const el = chipsListRef.current
        setChipsFade(!!el && el.scrollHeight - el.scrollTop - el.clientHeight > 1)
    }
    // staged chips are cleared whenever the set changes (loading it, or going back to the landing page)
    useEffect(() => { setPendingConcepts([]) }, [root])
    // a new page (e.g. Clear set → landing) starts with the magnifying glass at rest: light purple, not the
    // "clicked into" full colour left over from the click that navigated here (Clear set is inside the search bar)
    useEffect(() => { d3.select('#searchBtn').style('opacity', null) }, [root])
    // the search is always open on the landing page
    useEffect(() => { if (landing) setExpandedSearch(true) }, [landing])
    // push the results dropdown below the chips
    useLayoutEffect(() => {
        setChipsHeight(chipsRef.current && pendingConcepts.length > 0 ? chipsRef.current.offsetHeight + 6 : 0)
        updateChipsFade()
    }, [pendingConcepts, landing, expandedSearch])
    // chips and the load/add button only show while the search is open
    const showStaging = expandedSearch && pendingConcepts.length > 0

    function togglePending(d) {
        setPendingConcepts(prev => prev.some(p => p.concept_id === d.concept_id)
            ? prev.filter(p => p.concept_id !== d.concept_id)
            : [...prev, d])
    }
    function loadPending() {
        if (pendingConcepts.length === 0) return
        setRefresh(true)
        setLoading(true)
        // leave out concepts the API couldn't find, so adding to a set with missing concepts doesn't fail again
        const rootIds = root ? root.split(',').filter(id => !missingConcepts.includes(Number(id))) : []
        if (missingConcepts.length > 0) setExpression(prev => prev.filter(e => !missingConcepts.includes(Number(e.name))))
        const newIds = pendingConcepts.map(p => p.concept_id.toString()).filter(id => !rootIds.includes(id))
        navigate(`/${[...rootIds, ...newIds].join(',')}`)
    }

    // COUNT TYPE: toggle, or a dropdown when the expanded search would be narrower than MIN_SEARCH_WIDTH
    const MIN_SEARCH_WIDTH = 500
    const countOptions = [
        { value: 'record', label: 'Record Counts' },
        { value: 'person', label: 'Person Counts' },
        { value: 'prevalence', label: 'Prevalence' },
        { value: 'incidence', label: 'Incidence' },
        { value: 'measurement', label: 'Lab Values' },
    ]
    const [compactCounts, setCompactCounts] = useState(false)
    const [countsDropdownOpen, setCountsDropdownOpen] = useState(false)
    const countsToggleWidthRef = useRef(0)      // width of the full toggle, measured while it is visible
    const countsDropdownRef = useRef(null)

    async function sendFeedback(text) {
        const response = await fetch(`${API_BASE_URL}/sendFeedback`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({ feedback: text }) 
        })
        if (!response.ok) throw new Error(`Server error: ${response.status}`);
        return response.json().catch(() => ({}))
    }

    const handleFeedbackChange = (e) => {setText(e.target.value)}

    const handlePasteJson = () => {
        try {
            const parsed = JSON.parse(jsonInput);
            const items = parsed.items
            const obj = items.map(item => ({name:item.concept.CONCEPT_ID,exclude:item.isExcluded,descendants:item.includeDescendants}))
            setExpression(obj);
            setLoading(true)
            d3.select('#json-overlay').style('display','none')
            setJsonInput('')
            navigate(`/${obj.map(o => o.name).join(",")}`)
        } catch (error) {
            d3.select('#send-json').style('border','1px solid red')
            console.error("Invalid JSON", error);
        }
    }

    function searchConcepts(query, base = null) {
        if (!query || !searchIndex) return []
        const input = query.toLowerCase()
        let candidates
        if (base) candidates = base
        else {
            const candidateIndexes = new Set()
            const prefix = input.slice(0, 4)
            const nameMatches = searchIndex.name.get(prefix)
            const codeMatches = searchIndex.code.get(prefix.toUpperCase())
            const idMatches = searchIndex.id.get(prefix)
            nameMatches?.forEach(i => candidateIndexes.add(i))
            codeMatches?.forEach(i => candidateIndexes.add(i))
            idMatches?.forEach(i => candidateIndexes.add(i))
            candidates = [...candidateIndexes].map(i => conceptList[i])
        }
        return candidates.filter(d =>
            d._name.includes(input) ||
            d._id.includes(input) ||
            d._code.includes(input.toUpperCase())
        )
    }

    // rank: exact code > exact id > exact name > starts-with > contains
    // (numeric queries rank code/id prefixes before name prefixes, text queries the other way round)
    function searchRank(d, input) {
        const code = input.toUpperCase()
        if (d._code === code) return 0
        if (d._id === input) return 1
        if (d._name === input) return 2
        const numeric = !isNaN(input)
        const codeStarts = d._code.startsWith(code)
        const idStarts = d._id.startsWith(input)
        const nameStarts = d._name.startsWith(input)
        if (numeric) {
            if (codeStarts) return 3
            if (idStarts) return 4
            if (nameStarts) return 5
        } else {
            if (nameStarts) return 3
            if (codeStarts) return 4
            if (idStarts) return 5
        }
        return 6
    }
    function sortSearchResults(list, input) {
        const numeric = !isNaN(input)
        return list.sort((a, b) => {
            const diff = searchRank(a, input) - searchRank(b, input)
            if (diff !== 0) return diff
            // tie-break: shorter (closer) matches first, then alphabetical
            const ka = numeric ? a._code : a._name
            const kb = numeric ? b._code : b._name
            if (ka.length !== kb.length) return ka.length - kb.length
            return ka.localeCompare(kb)
        })
    }

    function handleChange() {
        const rawInput = inputRef.current.value
        const input = rawInput.toLowerCase()

        if (!input) {
            d3.select('#input-container').classed('searching', false)
            d3.select('#suggestions-container').style('visibility', 'hidden');
            setMatches([])
            setSearchResults([])
            setPrevSearch('')
            setSearchedQuery('')
            return
        }

        d3.select('#input-container').classed('searching', true)   // purple outline around the whole bar

        const base =
            input.startsWith(prevSearch) && searchResults.length
                ? searchResults
                : null

        const results = searchConcepts(input, base)
        setSearchResults(results)

        const vocabFiltered = searchFilter?.length
            ? results.filter(d => searchFilter.includes(d.vocabulary_id))
            : [...results]

        sortSearchResults(vocabFiltered, input)
        setMatches(vocabFiltered)
        setResultLimit(RESULT_BATCH)
        setPrevSearch(rawInput)
        setSearchedQuery(rawInput)
    }

    useEffect(() => {
        function handleDocumentClick(e) {
            const input = document.getElementById('input-container')
            const filter = document.getElementById('search-filter-container')
            // a removed chip is detached by the time this runs: treat it as an inside click
            if (input && filter && e.target.isConnected) {
                // clicking a result stages it, so the dropdown stays open
                if (!input.contains(e.target) && !filter.contains(e.target)) {
                    d3.select('#input-container').classed('searching', false)
                    d3.select('#suggestions-container').style('visibility', 'hidden')
                    setRefresh(prev => prev ? false : prev)
                    setShowFilter(prev => prev ? false : prev)
                    setSearchResults(prev => prev.length > 0 ? [] : prev)
                    // if (root) setExpandedSearch(prev => prev ? false : prev)
                    d3.select('#searchBtn').style('opacity', 0.5)
                }
            }

            const jsonPopup = document.getElementById('json-popup')
            const openJson = document.getElementById('upload-btn')
            if (jsonPopup && openJson && !jsonPopup.contains(e.target) && !openJson.contains(e.target)) {
                d3.select('#json-overlay').style('display', 'none')
                setJsonInput(prev => prev !== '' ? '' : prev)
            }

            const feedbackPopup = document.getElementById('feedback-popup')
            const openFeedback = document.getElementById('feedback-btn')
            if (feedbackPopup && openFeedback && !feedbackPopup.contains(e.target) && !openFeedback.contains(e.target)) {
                d3.select('#feedback-overlay').style('display', 'none')
                const feedbackEl = document.getElementById('feedback')
                if (feedbackEl) feedbackEl.value = ''
            }
        }

        document.addEventListener('click', handleDocumentClick)
        return () => document.removeEventListener('click', handleDocumentClick)
    }, [])

    useEffect(() => {
        if (searchedQuery) {
            const vocabFiltered = searchResults.filter(d => (searchFilter === undefined || searchFilter.length === 0) || searchFilter.includes(d.vocabulary_id))
            const input = inputRef.current ? inputRef.current.value.toLowerCase() : ''
            if (input) sortSearchResults(vocabFiltered, input)
            setMatches(vocabFiltered)
            setResultLimit(RESULT_BATCH)
        }
    },[searchFilter])

    // row click, (+) Add and Enter all toggle the concept's selection; concepts already in the set can't be selected
    function selectResult(d) {
        const rootIds = root ? root.split(',').map(Number) : []
        if (!rootIds.includes(d.concept_id)) togglePending(d)
    }

    // result rows: name on the first line, code · id · vocabulary on the second, and an Add / Selected / In set button
    useEffect(() => {
        const rootIds = root ? root.split(',').map(Number) : []
        const pendingIds = pendingConcepts.map(p => p.concept_id)
        const state = d => rootIds.includes(d.concept_id) ? 'in-set' : pendingIds.includes(d.concept_id) ? 'selected' : 'add'
        const btnHtml = {
            'add': '<i class="fa-solid fa-plus"></i>Add to Set',
            'selected': '<i class="fa-solid fa-check"></i>Added',
            'in-set': '<i class="fa-solid fa-check"></i>In Set',
        }
        d3.select('#searchConcept').style('padding-left','40px')
        d3.select('#suggestions-list').selectAll('.suggestion').data(suggestions, d => d.concept_id)
            .join(enter => {
                const row = enter.append('div')
                    .classed('suggestion',true)
                    .attr('id', d => 'suggestion-'+d.concept_id)
                const text = row.append('div').classed('name-container',true)
                text.append('p').classed('suggestion-name',true).text(d => d.concept_name)
                const meta = text.append('p').classed('suggestion-meta',true)
                meta.append('span').classed('suggestion-label',true).text('Code:')
                meta.append('span').classed('num',true).text(d => d.concept_code)
                meta.append('span').classed('suggestion-sep',true)
                meta.append('span').classed('suggestion-label',true).text('Id:')
                meta.append('span').classed('num',true).text(d => d.concept_id)
                meta.append('span').classed('suggestion-sep',true)
                meta.append('span').classed('suggestion-label',true).text('Vocabulary:')
                meta.append('span').text(d => d.vocabulary_id)
                row.append('div').classed('cs-btn',true)
                return row
            })
            .attr('class', d => `suggestion ${state(d)}`)
            .attr('title', d => state(d) === 'in-set' ? 'Already in the concept set' : null)
            .on('click', (e,d) => selectResult(d))
            .select('.cs-btn')
                .attr('class', d => `cs-btn ${state(d)}`)
                .html(d => btnHtml[state(d)])
    }, [suggestions,root,pendingConcepts])

    // keyboard highlight
    useEffect(() => { setActiveIndex(-1) }, [matches])
    useEffect(() => {
        const rows = d3.select('#suggestions-list').selectAll('.suggestion')
        rows.classed('active', (d,i) => i === activeIndex)
        const el = rows.nodes()[activeIndex]
        if (el) el.scrollIntoView({ block: 'nearest' })
    }, [activeIndex, suggestions, pendingConcepts, root])   // the rows effect resets row classes on these too

    function handleSearchKeyDown(e) {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            if (suggestions.length === 0) return
            e.preventDefault()
            d3.select('#suggestions-container').style('visibility','visible')
            setActiveIndex(i => e.key === 'ArrowDown' ? Math.min(i + 1, suggestions.length - 1) : Math.max(i - 1, 0))
        } else if (e.key === 'Enter') {
            e.preventDefault()
            if (activeIndex >= 0 && suggestions[activeIndex]) selectResult(suggestions[activeIndex])
        } else if (e.key === 'Escape') {
            d3.select('#suggestions-container').style('visibility','hidden')
            setActiveIndex(-1)
        }
    }

    function clearSearch() {
        inputRef.current.value = ''
        setQuery('')
        handleChange()
        inputRef.current.focus()
    }

    // dropdown is open whenever there's a searched query (it also shows "0 results")
    useEffect(()=>{
        d3.select('#suggestions-container').style('visibility', searchedQuery ? 'visible' : 'hidden')
    }, [suggestions, searchedQuery])

    // keep the results dropdown inside the window: at most 300px, less if there isn't that much room below it
    useEffect(() => {
        const fit = () => {
            const input = document.getElementById('input-container')
            if (!input) return
            const top = input.getBoundingClientRect().top + 45 + chipsHeight
            const available = window.innerHeight - top - 16
            d3.select('#suggestions-container').style('max-height', Math.max(120, Math.min(300, available)) + 'px')
        }
        fit()
        window.addEventListener('resize', fit)
        return () => window.removeEventListener('resize', fit)
    }, [chipsHeight, suggestions, landing])

    useEffect(() => {
        inputRef.current.value = ''
        setQuery('')
        d3.select('#input-container').classed('searching', false)
        if (refresh) setExpandedSearch(false)
        // else setExpandedSearch(true)
    }, [refresh])

    useEffect(() => {
        d3.select('#search-filters').selectAll('.vocab-filter-item').data(allVocabularies, d => d)
            .join(enter => {
                const container = enter.append('div')
                    .classed('vocab-filter-item',true) 
                    .style('display','flex') 
                    .style('align-items','center')
                    .style('margin-right','10px')
                    .style("height",'24px')
                container.append('div') 
                    .classed('vocab-check-box checkBox flex',true)
                    .each(function () { d3.select(this).append('i').classed('fa-solid fa-check', true) })
                    .classed('checked', d => searchFilter.includes(d))
                    .on('click', (e,d) => {
                        if (!searchFilter.includes(d)) setSearchFilter(prev => [...prev, d])
                        else {
                            const newFilter = searchFilter.filter(c => c !== d)  
                            setSearchFilter(newFilter)
                        } 
                    })
                container.append('p')
                    .classed('vocab-p',true)
                    .style('width','100%')
                    .style('font-weight', d => searchFilter.includes(d) ? 500 : 400)
                    .style('color', d => searchFilter.includes(d) ? '#1d1d23' : '#565867')
                    .html(d => d)
            },update =>{
                update.select('.vocab-check-box')
                    .classed('checked', d => searchFilter.includes(d))
                    .on('click', (e,d) => {
                        if (!searchFilter.includes(d)) setSearchFilter(prev => [...prev, d])
                        else {
                            const newFilter = searchFilter.filter(c => c !== d)  
                            setSearchFilter(newFilter)
                        } 
                    })
                update.select('.vocab-p')
                    .style('font-weight', d => searchFilter.includes(d) ? 500 : 400)
                    .style('color', d => searchFilter.includes(d) ? '#1d1d23' : '#565867')
                    .html(d => d)
            })
    },[allVocabularies,searchFilter])

    useEffect(() => {
        if (expandedSearch && d3.select('#search-container')) {
            d3.select('#input-container').transition().style('width','100%')
            d3.select('#searchConcept').transition().style('display','block')
        }
        else {
            // collapsed: just the icon, or the icon plus Clear set when a set is loaded (sized by its content)
            if (root) d3.select('#input-container').interrupt().style('width', null)
            else d3.select('#input-container').transition().style('width','42px')
            d3.select('#searchConcept').transition().style('display','none')
            d3.select('#searchBtn').style('opacity',0.5)
            inputRef.current.value = ''
            // close the results dropdown and vocabulary filter too (the search button is inside the
            // input container, so the click-outside handler doesn't close them)
            d3.select('#input-container').classed('searching', false)
            d3.select('#suggestions-container').style('visibility','hidden')
            setMatches([])
            setSearchResults([])
            setPrevSearch('')
            setSearchedQuery('')
            setQuery('')
            setShowFilter(false)
        }
    },[expandedSearch, root])

    // switch the count toggle to a dropdown when
    //   - expanded search: the search would be narrower than MIN_SEARCH_WIDTH
    //   - collapsed search: the header items don't fit in the header
    useEffect(() => {
        const searchEl = document.getElementById('search-container')
        const headerEl = document.getElementById('header')
        if (!searchEl || !headerEl) return
        const recordToggleWidth = () => {
            const toggleEl = document.getElementById('counts-toggle')
            if (toggleEl && toggleEl.offsetWidth > 0) countsToggleWidthRef.current = toggleEl.offsetWidth
        }
        const dropdownWidth = () => countsDropdownRef.current ? countsDropdownRef.current.offsetWidth : 0
        const check = () => {
            if (!expandedSearch) {
                // width the header's in-flow items need (overlays and popups are absolute/fixed, so skipped)
                const hs = getComputedStyle(headerEl)
                const items = [...headerEl.children].filter(el => {
                    const cs = getComputedStyle(el)
                    return cs.display !== 'none' && cs.position !== 'absolute' && cs.position !== 'fixed'
                })
                const needed = items.reduce((sum, el) => sum + el.getBoundingClientRect().width, 0)
                    + (parseFloat(hs.columnGap) || 0) * Math.max(0, items.length - 1)
                    + parseFloat(hs.paddingLeft) + parseFloat(hs.paddingRight)
                const available = headerEl.clientWidth
                setCompactCounts(compact => {
                    if (!compact) { recordToggleWidth(); return needed > available }
                    // compact: only go back if everything still fits once the full toggle returns
                    return needed - dropdownWidth() + countsToggleWidthRef.current > available
                })
                return
            }
            // the in-bar actions (clear search, Filter, Clear set) take their width from the text box
            // (Add to Set / Load Visualization sit with the chips / under Paste Concept Set, so they take nothing)
            const extraWidth = ['search-actions'].reduce((sum, id) => {
                const el = document.getElementById(id)
                return el ? sum + el.offsetWidth + parseFloat(getComputedStyle(el).marginLeft) : sum
            }, 0)
            const searchWidth = searchEl.getBoundingClientRect().width - extraWidth
            setCompactCounts(compact => {
                if (!compact) { recordToggleWidth(); return searchWidth < MIN_SEARCH_WIDTH }
                // compact: only go back if the search would still have room once the full toggle returns
                const widthWithToggle = searchWidth - (countsToggleWidthRef.current - dropdownWidth())
                return widthWithToggle < MIN_SEARCH_WIDTH
            })
        }
        check()
        const observer = new ResizeObserver(check)
        observer.observe(headerEl)
        observer.observe(searchEl)
        return () => observer.disconnect()
    }, [expandedSearch, root, nodes, isMeasurement, showStaging])

    // close the count dropdown on outside click, or when it is no longer shown
    useEffect(() => {
        if (!compactCounts) { setCountsDropdownOpen(false); return }
        if (!countsDropdownOpen) return
        const onDown = e => { if (countsDropdownRef.current && !countsDropdownRef.current.contains(e.target)) setCountsDropdownOpen(false) }
        document.addEventListener('mousedown', onDown)
        return () => document.removeEventListener('mousedown', onDown)
    }, [compactCounts, countsDropdownOpen])

    // header toggles: position the sliders whenever they're (re)shown or their value changes
    const countOrder = ['record', 'person', 'prevalence', 'incidence', 'measurement']
    useLayoutEffect(() => {
        const place = () => {
            moveSlider(relationship === 'mappings' ? 1 : 0, 100, 'relationship')
            moveSlider(Math.max(0, countOrder.indexOf(countType)), 100, 'counts')
        }
        place()
        // tabs can still change size after this (fonts loading, header layout), so follow their size too
        const observer = new ResizeObserver(place)
        ;['relationship-toggle', 'counts-toggle'].forEach(id => { const el = document.getElementById(id); if (el) observer.observe(el) })
        return () => observer.disconnect()
    }, [relationship, countType, compactCounts, isMeasurement, root, nodes.length > 0])

    function selectCountType(value) {
        const index = countOptions.findIndex(o => o.value === value)
        setCountType(value)
        moveSlider(index, 100, 'counts')   // keep the toggle's slider in sync for when it comes back
        setCountsDropdownOpen(false)
    }

    return (
        <div id = "header">
            <div id = 'header-title'><img id = 'finnGen-logo' src={finngen} alt="FinnGen logo" title = "Start over" role = "link" onClick = {() => navigate('/')}/></div>
            
            {/* landing: the search and Paste Concept Set stay hidden (still mounted, the refs need them) until the search data loads; App shows the loader meanwhile */}
            <div id = 'search-container' className = {`${landing ? 'landing' : ''} ${landing && conceptList.length === 0 ? 'search-pending' : ''}`}>
                {/* {landing && <img id = 'landing-logo' src={finngenMark} alt="FinnGen logo"/>} */}
                <div className = {`${!expandedSearch ? "searchAsBtn" : ""} ${!expandedSearch && root ? "has-set" : ""} ${conceptList.length > 0 ? "search-ready" : ""}`} id = "input-container" onClick = {() => {if(!expandedSearch) setExpandedSearch(true)}} style = {{pointerEvents: conceptList.length > 0 ? 'all' : 'none'}}>
                    <textarea
                        ref={inputRef}
                        id="searchConcept"
                        aria-label="Search concepts by code, id, or name"
                        placeholder= {expandedSearch || !root || loading ? "Search by concept code, id, or name" : ''}
                        onClick = {() => {
                            setRefresh(false)
                            d3.select('#searchBtn').style('opacity',1)
                            if (searchedQuery) d3.select('#suggestions-container').style('visibility','visible')
                        }}
                        onChange = {(e) => {
                            setQuery(e.target.value)
                            const timeout = setTimeout(() => {
                                handleChange()
                            }, 500)
                            return () => clearTimeout(timeout)
                        }}
                        onKeyDown = {handleSearchKeyDown}
                    />

                    <FontAwesomeIcon className = {`fa-search btn ${!expandedSearch ? "searchAsBtnColor" : ""}`} id = "searchBtn" role = "button" aria-label = "Search" aria-hidden = {false} icon={faSearch} onClick = {() => {if (!landing) setExpandedSearch(!expandedSearch)}}></FontAwesomeIcon>
                    

                    {/* <div class = "scroll-container" id = "search-root-container" style = {{display: refresh && !loading ? 'flex' : 'none'}}></div> */}
                    
                    {/* header: the chips and Add to Set share a row, so staging a concept doesn't narrow the search */}
                    {showStaging && <div id = "pending-chips" ref = {chipsRef}>
                        <div id = "pending-chips-main">
                        {pendingConcepts.length > 1 && <div id = "pending-summary">
                            <span>{pendingConcepts.length} added</span>
                            {/* <span className = "pending-summary-dot">·</span> */}
                            <span className = "btn textBtn" id = "clear-pending" role = "button" onClick = {() => setPendingConcepts([])}>Clear all</span>
                        </div>}
                        <div id = "pending-chips-list" className = {chipsFade ? 'fade' : ''} ref = {chipsListRef} onScroll = {updateChipsFade}>
                        {pendingConcepts.map(p => (
                            <div key = {p.concept_id} className = "pending-chip btn" role = "button" title = "Remove" onClick = {() => togglePending(p)}>
                                <span className = "label-text selectedText">{p.concept_name}</span>
                                <span className = "label-code num">{p.concept_code}</span>
                                <span className = "label-vocab">{p.vocabulary_id}</span>
                                <FontAwesomeIcon className = "pending-chip-x" icon={faX} />
                            </div>
                        ))}
                        </div>
                        </div>
                        {!landing && <button className = "btn mainBtn" id = "load-viz-btn" onClick = {loadPending}>Add to Set</button>}
                    </div>}

                    <div className="dropdown-content dropShadow" id = "suggestions-container" style = {{top: 45 + chipsHeight}}>
                        <div id = "suggestions-header">
                            <span>{matches.length.toLocaleString()} result{matches.length === 1 ? '' : 's'} for “{searchedQuery}”</span>
                            {/* <span>↑↓ to move · Enter to select</span> */}
                        </div>
                        <div id = "suggestions-list"></div>
                        {matches.length > suggestions.length && <div id = "suggestions-footer">
                            <span className = "btn" id = "show-more-results" role = "button" onClick = {() => setResultLimit(l => l + RESULT_BATCH)}>Show more results</span>
                            <span>Showing {suggestions.length.toLocaleString()} of {matches.length.toLocaleString()}</span>
                        </div>}
                    </div>

                    {/* clear search · Filter · Clear set (collapsed: only Clear set, when a set is loaded) */}
                    <div id = "search-actions" style = {{display: expandedSearch || root ? 'flex' : 'none'}}>
                        {expandedSearch && <>
                        <div className = "btn" id = "clear-search-btn" role = "button" aria-label = "Clear search" title = "Clear search"
                            style = {{visibility: query ? 'visible' : 'hidden'}} onClick = {clearSearch}>
                            <FontAwesomeIcon icon={faX} />
                        </div>
                        <div className = "search-divider"></div>
                        <div className = {`btn search-action-btn ${searchFilter.length > 0 || showFilter ? 'active' : ''}`} id = "filter-search" role = "button"
                            title = {searchFilter.length > 0 ? searchFilter.join(', ') : 'Filter by vocabulary'}
                            onClick = {() => setShowFilter(!showFilter)}>
                            <FontAwesomeIcon icon={faSliders} />Filter
                        </div>
                        </>}
                        {!landing && <>
                            <div className = "search-divider"></div>
                            <div className = "btn search-action-btn" id = "clear-set-btn" role = "button" title = "Clear the concept set and start over" onClick = {(e) => {e.stopPropagation(); navigate('/')}}>
                                Clear Set<FontAwesomeIcon className = "clear-set-x" icon={faX} />
                            </div>
                        </>}
                    </div>
                </div>   
                {/* landing: Load Visualization hangs below Paste Concept Set, out of the row, so selecting a concept
                    doesn't narrow the search bar and results (in the header, Add to Set sits with the chips) */}
                <div id = "upload-actions">
                    <button className = "btn mainBtn highlight accentBtn" id = "upload-btn" onClick={()=>d3.select('#json-overlay').style('display','flex')}>Paste Concept Set</button>
                    {showStaging && landing && <button className = "btn mainBtn" id = "load-viz-btn" onClick = {loadPending}>Load Visualization</button>}
                </div>
                <div className = "dropShadow" id = "search-filter-container" style = {{display:showFilter ? 'flex' : 'none', flexDirection:'column',alignItems:'flex-start',justifyContent:'center',zIndex:3000}}>
                    <div style = {{width:'100%',display:'flex',alignItems:'center',justifyContent:'space-between'}}>
                        <h1 style = {{marginRight:10,fontWeight:400,paddingBottom:5}}>Vocabulary Filter</h1>
                        <div className = "btn textBtn" onClick = {() => setSearchFilter([])} style = {{display: searchFilter.length > 0 ? 'block' : 'none'}}>Clear</div> 
                    </div>
                    <div style = {{display:'flex',flexWrap:'wrap',maxWidth:'100%'}} id = "search-filters"></div>
                    {/* <div className = "btn greyBtn" onClick = {() => setShowFilter(false)} style = {{backgroundColor:searchFilter.length > 0 ? '#e8e8e8' : 'transparent',color:searchFilter.length > 0 ? '#1d1d23' : '#4c4c4c9',alignSelf:'flex-end'}}>Confirm</div> */}
                </div> 
            </div>
            
            <div id = 'app-controls'
                className = {expandedSearch ? '' : 'controls-centered'}
                style = {{display: root && nodes.length > 0 ? 'flex' : 'none'}}>
                <div className = 'toggle' id = "relationship-toggle">
                    <div className = 'mainBtn slider' id='slider-relationship'>''</div>

                    <div className = 'btn toggle-itm' role = 'button' aria-pressed = {relationship === 'descendants'} id = 'descendants-toggle' onClick={() => {setRelationship('descendants');moveSlider(0,100,'relationship');updateInclusions('descendants',countType,true)}} style = {{fontWeight:relationship === 'descendants' ? 500 : 400,color:relationship === 'descendants' ? '#1d1d23' : '#565867'}}>Descendants</div>
                    <div className = 'btn toggle-itm' role = 'button' aria-pressed = {relationship === 'mappings'} id = 'mappings-toggle' onClick={() => {setRelationship('mappings');moveSlider(1,100,'relationship');updateInclusions('mappings',countType,true)}} style = {{fontWeight:relationship === 'mappings' ? 500 : 400,color:relationship === 'mappings' ? '#1d1d23' : '#565867'}}>Mappings</div>
                </div>
                {compactCounts && (
                    <div className = 'dropdownContainer' id = 'counts-dropdown' ref = {countsDropdownRef} style = {{flexGrow:0,fontSize:10}}>
                        <div className = 'dropdownHeader btn' id = 'header-counts' style = {{overflow:'hidden'}} onClick = {() => setCountsDropdownOpen(!countsDropdownOpen)}>
                            <p className = 'dropdownTitle' style = {{color:'#1d1d23',whiteSpace:'nowrap'}}>{(countOptions.find(o => o.value === countType) || countOptions[0]).label}</p>
                            <FontAwesomeIcon className = 'dropBtn icon' icon = {countsDropdownOpen ? faCaretUp : faCaretDown}/>
                        </div>
                        <div className = 'dropdownContent dropShadow' id = 'dropdown-counts' style = {{visibility: countsDropdownOpen ? 'visible' : 'hidden', left:0}}>
                            {countOptions.filter(o => o.value !== 'measurement' || isMeasurement).map(o => (
                                <p key = {o.value} className = 'btn counts-option' id = {o.value + '-option'} role = 'button' aria-pressed = {countType === o.value}
                                    onClick = {() => selectCountType(o.value)}
                                    style = {{fontWeight: countType === o.value ? 500 : 400, color: countType === o.value ? '#1d1d23' : undefined}}>
                                    {o.label}
                                </p>
                            ))}
                        </div>
                    </div>
                )}
                {/* kept mounted (hidden) in compact mode so the slider position and element ids survive */}
                <div className = 'toggle' id = "counts-toggle" style = {{display: compactCounts ? 'none' : 'grid'}}>
                    <div className = 'mainBtn slider' id='slider-counts'>''</div>

                    <div className = 'btn toggle-itm' role = 'button' aria-pressed = {countType === 'record'} id = 'record-toggle' onClick={() => {setCountType('record');moveSlider(0,100,'counts')}} style = {{fontWeight:countType === 'record' ? 500 : 400,color:countType === 'record' ? '#1d1d23' : '#565867'}}>Record Counts</div>
                    <div className = 'btn toggle-itm' role = 'button' aria-pressed = {countType === 'person'} id = 'person-toggle' onClick={() => {setCountType('person');moveSlider(1,100,'counts')}} style = {{fontWeight:countType === 'person' ? 500 : 400,color:countType === 'person' ? '#1d1d23' : '#565867'}}>Person Counts</div>
                    <div className = 'btn toggle-itm' role = 'button' aria-pressed = {countType === 'prevalence'} id = 'prevalence-toggle' onClick={() => {setCountType('prevalence');moveSlider(2,100,'counts')}} style = {{fontWeight:countType === 'prevalence' ? 500 : 400,color:countType === 'prevalence' ? '#1d1d23' : '#565867'}}>Prevalence</div>
                    <div className = 'btn toggle-itm' role = 'button' aria-pressed = {countType === 'incidence'} id = 'incidence-toggle' onClick={() => {setCountType('incidence');moveSlider(3,100,'counts')}} style = {{fontWeight:countType === 'incidence' ? 500 : 400,color:countType === 'incidence' ? '#1d1d23' : '#565867'}}>Incidence</div>
                    <div className = 'btn toggle-itm' role = 'button' aria-pressed = {countType === 'measurement'} id = 'measurement-toggle' onClick={() => {setCountType('measurement');moveSlider(4,100,'counts')}} style = {{display: isMeasurement ? 'flex' : 'none',fontWeight:countType === 'measurement' ? 500 : 400,color:countType === 'measurement' ? '#1d1d23' : '#565867'}}>Lab Values</div>
                </div>
            </div>

            <div id = "header-btns">
                <div className = "textBtn btn" id = "feedback-btn" 
                    onClick={() => {
                        d3.select('#feedback').style('display','block')
                        d3.select('#send-feedback').style('display','block')
                        d3.select('#close-feedback').style('display','block')
                        d3.select('#popup-title-feedback').style('display','block')
                        d3.select('#feedback-sent').style('display','none')
                        d3.select('#feedback-overlay').style('display','flex')
                    }}
                >Send Feedback</div>
                <div className = 'flex btn' id = "api-info"
                    onMouseOver={() => d3.select('#api-popup').style('display','block')}
                    onMouseOut={() => d3.select('#api-popup').style('display','none')}
                ><InfoIcon /></div>    
            </div> 

            <div className = "dropShadow" id = "api-popup" style = {{display:'none'}}>
                <p><span className = "api-popup-title">app version:</span>{version}</p>
                <p><span className = "api-popup-title">commit sha:</span>{commitSha}</p>
                <p><span className = "api-popup-title">cdm source abbreviation:</span>{apiInfo?.cdm_source_abbreviation}</p>
                <p><span className = "api-popup-title">cdm source name:</span>{apiInfo?.cdm_source_name}</p>
                <p><span className = "api-popup-title">romop api version:</span>{apiInfo?.romop_api_version}</p>
                <p><span className = "api-popup-title">vocabulary version:</span>{apiInfo?.vocabulary_version}</p>
            </div>

            <div className="overlayEl" id = 'feedback-overlay'>
                <div className="popup" id = 'feedback-popup'>
                    <FontAwesomeIcon className = 'fa-lg close-popup' id = 'close-feedback' icon={faX} 
                        onClick={() => {
                            d3.select('#feedback-overlay').style('display','none')
                            document.getElementById('feedback').value = ''
                        }}
                    />
                    <h2 className = "popup-title" id='popup-title-feedback'>Send Feedback</h2>
                    <h2 id = "feedback-sent" style = {{display:'none'}}>Feedback sent!</h2>
                    <textarea className = 'text-area' id="feedback" placeholder="Write your feedback..." onChange={handleFeedbackChange}></textarea>
                    <button className = 'send-input' id="send-feedback" style = {{border: text.length > 0 ? '1px solid var(--textlight)' : 'none'}}
                        onClick={ async () => {
                            const text = document.getElementById('feedback').value.trim()
                            if (!text) return
                            try {
                                await sendFeedback(text)
                                d3.select('#feedback').style('display','none')
                                d3.select('#send-feedback').style('display','none')
                                d3.select('#close-feedback').style('display','none')
                                d3.select('#popup-title-feedback').style('display','none')
                                d3.select('#feedback-sent').style('display','block')
                                setTimeout(() => {
                                    d3.select('#feedback-overlay').style('display','none')
                                    document.getElementById('feedback').value = ''
                                }, 1000)
                            } catch (err) {
                                d3.select('#send-feedback').style('border','1px solid red')
                                console.error("Invalid feedback", err)
                            } 
                        }}
                    >Send</button>  
                </div>
            </div>

            <div className="overlayEl" id = 'json-overlay'>
                <div className="popup" id = 'json-popup' style = {{height:'60%'}}>
                    <FontAwesomeIcon className = 'fa-lg close-popup' id = 'close-json' icon={faX} 
                        onClick={() => {
                            d3.select('#json-overlay').style('display','none')
                            setJsonInput('')
                        }}
                    />
                    <h2 className = "popup-title">Paste JSON</h2>
                    <textarea
                        rows={15}
                        cols={80}
                        value={jsonInput}
                        onChange={(e) => setJsonInput(e.target.value)}
                        placeholder="Paste JSON..."
                        id="json"
                        className='text-area'
                    />
                    <button className = 'send-input' id="send-json" style = {{border: jsonInput.length > 0 ? '1px solid var(--textlight)' : 'none'}}
                        onClick={handlePasteJson}
                    >Submit</button>  
                </div>
            </div>
        </div>
    )    
}

export default Header;