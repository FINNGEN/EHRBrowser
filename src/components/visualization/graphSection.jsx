import React, { useEffect, useLayoutEffect, useRef, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faArrowLeft, faLessThanEqual } from '@fortawesome/free-solid-svg-icons'
import { faCaretDown } from '@fortawesome/free-solid-svg-icons'
import { faCaretUp } from '@fortawesome/free-solid-svg-icons'
import { faChevronDown } from '@fortawesome/free-solid-svg-icons'
import { faCheck } from '@fortawesome/free-solid-svg-icons'
import { faX } from '@fortawesome/free-solid-svg-icons'
import { createInfoIconNode } from '../infoIcon'
import openedEye from '../../img/opened-eye.svg'
import closedEye from '../../img/closed-eye.svg'
import rootLineIcon from '../../img/root-line.svg'
import YearFilter from '../yearFilter'
import * as d3 from "d3";
import textures from 'textures';

function GraphSection (props) {
    const navigate = useNavigate()
    const color = props.color
    const selectedConcepts = props.selectedConcepts
    const setSelectedConcepts = props.setSelectedConcepts
    const rootConcepts = props.rootConcepts
    const tooltipHover = props.tooltipHover
    const graphFilter = props.graphFilter
    const setGraphFilter = props.setGraphFilter
    // const conceptHover = props.conceptHover
    const extent = props.extent
    const setExtent = props.setExtent
    const openFilters = props.openFilters
    const setOpenFilters = props.setOpenFilters
    const stackData = props.stackData
    const inclusions = props.inclusions
    const generateColor = props.generateColor
    const rootLine = props.rootLine
    // const setRoot = props.setRoot
    // const filterData.age = props.filterData.age
    // const filterData.gender = props.filterData.gender
    // const filterData.source = props.filterData.source
    const filterData = props.filterData
    const maxGender = props.maxGender
    const getConceptInfo = props.getConceptInfo
    const zoomed = props.zoomed
    const setZoomed = props.setZoomed
    const hovered = props.hovered
    const setHovered = props.setHovered
    const graphSectionWidth = props.graphSectionWidth
    const colorList = props.colorList
    const annotations = props.annotations
    const relationship = props.relationship
    const showRootLine = props.showRootLine
    const setShowRootLine = props.setShowRootLine
    const showConfirmationPopup = props.showConfirmationPopup
    const showActionLabel = props.showActionLabel
    const countType = props.countType
    const setCountType = props.setCountType
    const moveSlider = props.moveSlider
    const fullTree = props.fullTree
    // const personData = props.personData
    const formatThousands = props.formatThousands
    const rootExtent = props.rootExtent
    const yearSelection = props.yearSelection
    const setYearSelection = props.setYearSelection
    const personFilterData = props.personFilterData
    const allNodesMap = props.allNodesMap
    const upsetZoomedOut = props.upsetZoomedOut
    const setUpsetZoomedOut = props.setUpsetZoomedOut
    const setLoading = props.setLoading
    const nodes = props.nodes
    const graphLoading = props.graphLoading
    // const prevalenceData = props.prevalenceData
    // const incidenceData = props.incidenceData
    const personData = props.personData
    const personVizType = props.personVizType
    const setPersonVizType = props.setPersonVizType
    const measurementData = props.measurementData
    const showConfirmation = props.showConfirmation
    const isLeaf = props.isLeaf
    const updateConcepts = props.updateConcepts
    const getNewInclusions = props.getNewInclusions
    const showTooltipPreview = props.showTooltipPreview
    const scheduleHide = props.scheduleHide
    const prevalenceData = props.prevalenceData
    const incidenceData = props.incidenceData
    const resetRef = props.resetRef
    const drawnGroup = props.drawnGroup
    const selectedConceptMap = props.selectedConceptMap
    const graphHover = props.graphHover
    const setGraphHover = props.setGraphHover
    const stackOrder = props.stackOrder
    const rootLineFor = props.rootLineFor

    // SPLIT VIEW (record counts). With AUTO_SPLIT on, 'auto' turns the split on when the largest hierarchy peaks
    // at 10x+ the smallest; while it's off, the split is only ever turned on by the user.
    const AUTO_SPLIT = false
    const [splitPref, setSplitPref] = useState('auto')     // 'auto' | 'on' | 'off'
    useEffect(() => { setSplitPref('auto') }, [rootConcepts])
    // each root's hierarchy (itself, its descendants and their mappings) among the plotted concepts, grouped by size
    const splitGroups = useMemo(() => {
        if (!rootConcepts || rootConcepts.length < 2 || !fullTree.nodes || !stackData || stackData.length === 0) return null
        const nodeMap = new Map(fullTree.nodes.map(n => [n.name, n]))
        const keys = selectedConcepts.map(c => c.name)
        const members = rootConcepts.map(r => {
            const desc = new Set(nodeMap.get(r)?.descendants || [])
            desc.add(r)
            const mapped = new Set()
            desc.forEach(dn => (nodeMap.get(dn)?.mappings || []).forEach(m => mapped.add(m.name ?? m)))
            const rootKeys = keys.filter(k => desc.has(k) || mapped.has(k))   // a shared concept goes in every hierarchy it belongs to
            const peak = d3.max(stackData, row => d3.sum(rootKeys, k => row[k] ?? 0)) || 0
            return { root: r, keys: rootKeys, peak }
        }).filter(m => m.keys.length > 0)
        if (members.length < 2) return null
        members.sort((a, b) => b.peak - a.peak)
        const ratio = members[0].peak / Math.max(members[members.length - 1].peak, 1)
        // group hierarchies within 10x of the group's largest
        const groups = []
        members.forEach(m => {
            const g = groups[groups.length - 1]
            if (g && g.peak / Math.max(m.peak, 1) < 10) g.members.push(m)
            else groups.push({ peak: m.peak, members: [m] })
        })
        return { members, groups, ratio }
    }, [rootConcepts, fullTree, stackData, selectedConcepts])
    const splitOn = !!splitGroups && (splitPref === 'on' || (AUTO_SPLIT && splitPref === 'auto' && splitGroups.ratio >= 10))
    const splitPanels = useMemo(() => {
        if (!splitOn) return null
        // by size group; if everything is a similar size (manual split), one panel per hierarchy
        const groups = splitGroups.groups.length > 1 ? splitGroups.groups : splitGroups.members.map(m => ({ members: [m] }))
        const order = selectedConcepts.map(c => c.name)
        return groups.map(g => {
            const keySet = new Set(g.members.flatMap(m => m.keys))
            const roots = g.members.map(m => m.root)
            // label: name + code for each root (names can repeat across vocabularies), at most two then "+n"
            const parts = roots.map(r => ({ name: getConceptInfo(r)?.concept_name ?? String(r), code: getConceptInfo(r)?.concept_code ?? '' }))
            return {
                id: 'panel-' + roots.join('-'),
                roots,
                keys: order.filter(k => keySet.has(k)),
                labelParts: parts.slice(0, 2),
                labelMore: Math.max(0, parts.length - 2),
            }
        })
    }, [splitOn, splitGroups, selectedConcepts])
    // Order by toggle: put its slider under the selected option (and follow size changes / re-showing)
    useLayoutEffect(() => {
        const place = () => moveSlider(stackOrder === 'size' ? 1 : 0, 100, 'order')
        place()
        const el = document.getElementById('order-toggle')
        if (!el) return
        const observer = new ResizeObserver(place)
        observer.observe(el)
        return () => observer.disconnect()
    }, [stackOrder, countType])
    const setStackOrder = props.setStackOrder
    const graphContainerRef = useRef()
    const upsetBarHoveredRef = useRef(false)   // true while an upset column is hovered, so the hovered effect doesn't override its highlight
    const annotationYearRef = useRef(null)   // year whose annotation tooltip is open via the ruler
    const upsetContainerRef = useRef()
    const upsetWrapperRef = useRef(null)     
    const upsetScrollRef = useRef(null)      
    const upsetNaturalSizeRef = useRef(null) 
    const [upsetOverflowing, setUpsetOverflowing] = useState(false)
    const [showLeftHint, setShowLeftHint] = useState(false)
    const [showRightHint, setShowRightHint] = useState(false)
    const margin = 20
    let hoverLabelCircle = false
    let brushing = false
    let zooming = false
    let x1,x2
    let brushMode = 'add'   // age drag: 'add' when it starts on an unselected band, 'remove' on a selected one
    let hoverTimeout = null
    let currentTarget = null
    const hoveredPointKey = useRef(null)
    const plotDotHoveredRef = useRef(false)   // pointer is on a time plot dot: no annotation tooltip
    const hoveredBucket = useRef(null)
    const headerHeightRef = useRef(0)
    const [labelsOpen, setLabelsOpen] = useState(true)
    const labelsDragRef = useRef(null)

    // DRAWING

    function createLinePattern(key, color, svgSelector = '#graph') {
        const svg = d3.select(svgSelector)
        let defs = svg.select('defs')
        if (defs.empty()) defs = svg.insert('defs', ':first-child')

        const patternId = `pattern-${svgSelector.replace('#', '')}-${key}`
        if (!defs.select(`#${CSS.escape(patternId)}`).empty()) return `url(#${patternId})`

        const size = 2
        const patt = defs.append('pattern')
            .attr('id', patternId)
            .attr('patternUnits', 'userSpaceOnUse')
            .attr('width', size)
            .attr('height', size)
        patt.append('path')
            .attr('d', `M0,${size} L${size},0 M-${size/2},${size/2} L${size/2},-${size/2}`)
            .attr('stroke', color)
            .attr('stroke-width', 1)
            .attr('fill', 'none')
        patt.append('path')
            .attr('d', `M0,${size*2} L${size*2},0 M-${size},${size} L${size},-${size}`)
            .attr('stroke', color)
            .attr('stroke-width', 1)
            .attr('fill', 'none')
        return `url(#${patternId})`
    }
    function createTopGradient(key, color, svgSelector) {
        const svg = d3.select(svgSelector)
        let defs = svg.select('defs')
        if (defs.empty()) defs = svg.insert('defs', ':first-child')

        const id = `hist-grad-${key}`
        let grad = defs.select(`#${id}`)
        if (grad.empty()) {
            grad = defs.append('linearGradient')
                .attr('id', id)
                .attr('x1', 0).attr('y1', 0)
                .attr('x2', 0).attr('y2', 1)   // top to bottom, relative to each rect
            grad.append('stop').attr('class', 'grad-top').attr('offset', '0%')
            grad.append('stop').attr('class', 'grad-bottom').attr('offset', '100%')
        }

        const base = d3.color(color) || d3.color('#999')
        grad.select('.grad-top').attr('stop-color', base.darker(0.5).formatHex())
        grad.select('.grad-bottom').attr('stop-color', base.formatHex())
        return `url(#${id})`
    }
    // UPSET HIGHLIGHTING
    // isActiveGroup(group) -> is this intersection highlighted; activeConcepts -> which set rows stay highlighted
    const UPSET_FADE_OPACITY = 0.35   // transparency of unhighlighted elements
    const UPSET_FADE_WHITE = 0.6      // how much white is mixed into unhighlighted elements (0-1)
    // filter that blends an element's colours toward white: c' = c*(1-k) + k
    function ensureUpsetFadeFilter() {
        const svg = d3.select('#upset-right-svg')
        if (svg.empty() || !d3.select('#upset-fade').empty()) return
        let defs = svg.select('defs')
        if (defs.empty()) defs = svg.insert('defs', ':first-child')
        const k = UPSET_FADE_WHITE, a = 1 - k
        // userSpaceOnUse so zero-width elements (vertical intersection lines) still render
        defs.append('filter')
            .attr('id', 'upset-fade')
            .attr('filterUnits', 'userSpaceOnUse')
            .attr('x', -10000).attr('y', -10000)
            .attr('width', 20000).attr('height', 20000)
            .append('feColorMatrix')
            .attr('type', 'matrix')
            .attr('values', `${a} 0 0 0 ${k}  0 ${a} 0 0 ${k}  0 0 ${a} 0 ${k}  0 0 0 1 0`)
    }
    function applyUpsetHighlight(isActiveGroup, activeConcepts) {
        const on = isActiveGroup !== null
        if (on) ensureUpsetFadeFilter()
        const fadeFilter = faded => faded ? 'url(#upset-fade)' : null

        const groupFaded = d => on && !isActiveGroup(d[0])
        d3.selectAll('.upsets')
            .style('filter', d => fadeFilter(groupFaded(d)))
            .transition()
            .style('opacity', d => groupFaded(d) ? UPSET_FADE_OPACITY : 1)

        const dotFaded = d => on && !isActiveGroup(d.group)
        d3.selectAll('.matrix-dot')
            .style('filter', d => fadeFilter(dotFaded(d)))
            .transition()
            .style('opacity', d => {
                const base = d.active ? 1 : 0.1
                return dotFaded(d) ? base * UPSET_FADE_OPACITY : base
            })

        const lineFaded = d => on && !isActiveGroup(d.group)
        d3.selectAll('.intersection-line')
            .style('filter', d => fadeFilter(lineFaded(d)))
            .transition()
            .style('opacity', d => lineFaded(d) ? 0.5 * UPSET_FADE_OPACITY : 0.5)

        const conceptFaded = d => on && !activeConcepts.includes(d.concept)
        d3.selectAll('.set-bar, .set-label')
            .style('filter', d => fadeFilter(conceptFaded(d)))
            .transition()
            .style('opacity', d => conceptFaded(d) ? UPSET_FADE_OPACITY : 1)
    }
    // highlight a single intersection (column hover); null clears
    function highlightUpset(activeGroup) {
        if (!activeGroup) return applyUpsetHighlight(null, [])
        applyUpsetHighlight(group => group === activeGroup, activeGroup.split('-'))
    }
    // highlight every intersection that contains a concept (concept id as a number)
    const upsetConceptId = concept => parseInt(String(concept).replace(/\D/g, ""))
    function highlightUpsetConcept(conceptId) {
        const conceptKey = d3.selectAll('.set-label').data().map(d => d.concept).find(c => upsetConceptId(c) === conceptId)
        if (conceptKey === undefined) return highlightUpset(null)
        applyUpsetHighlight(group => group.split('-').includes(conceptKey), [conceptKey])
    }

    function drawUpset() {
        if (!Array.isArray(personData) || personData.length === 0) return
        d3.select('#sets-layer').selectAll('*').remove()
        d3.select('#upsets-layer').selectAll('*').remove()
        d3.select('#types-layer').selectAll('*').remove()
        d3.select('#y-axis-layer').selectAll('*').remove()

        const sortedData = [...personData].sort((a, b) => {
            const aSize = a.group.split('-').length
            const bSize = b.group.split('-').length
            if (aSize === 1 && bSize > 1) return -1
            if (aSize > 1 && bSize === 1) return 1
            return b.person_counts - a.person_counts
        }).slice(0, 40)

        const sortedIndexMap = new Map(sortedData.map((d, i) => [d.group, i]))
        const upsets = sortedData.map(d => [d.group, d.person_counts])
        const concepts = sortedData.flatMap(d => d.group.split('-')).filter((e, n, l) => l.indexOf(e) === n)

        const setTotals = concepts.map(concept => {
            const individual = sortedData
                .filter(d => d.group === concept)
                .reduce((sum, d) => sum + d.person_counts, 0)
            const intersection = sortedData
                .filter(d => d.group !== concept && d.group.split('-').includes(concept))
                .reduce((sum, d) => sum + d.person_counts, 0)
            const code = getConceptInfo(parseInt(concept.replace(/\D/g, ""))).concept_code
            const name = parseInt(concept.replace(/\D/g, ""))
            const node = fullTree.allNodes.find(n => n.name === name)
            return { concept, name, code, node, individual, intersection, total: individual + intersection }
        })
        const maxSetTotal = d3.max(setTotals, d => d.total)

        
        const setWidth = 140
        const setGap = 5
        const yAxisGap = 0
        const columnWidth = 30
        const columnGap = 10

        function measureTextWidth(text, fontSize = 10) {
            const svg = d3.select('body').append('svg').attr('width', 0).attr('height', 0)
            const textEl = svg.append('text').style('font-size', `${fontSize}px`).text(text)
            const width = textEl.node().getBBox().width
            svg.remove()
            return width
        }
        const codes = concepts.map(concept => getConceptInfo(parseInt(concept.replace(/\D/g, ""))).concept_code)
        const labelWidth = d3.max(codes.map(c => measureTextWidth(c))) + 10

        const margin = {
            top: 40, right: 40, bottom: 50,
            left: setWidth + labelWidth + setGap * 2 + yAxisGap
        }

        const idealBarHeight = 260
        const idealRowHeight = 30
        const MIN_BAR_HEIGHT = 80
        const MIN_ROW_HEIGHT = 12

        const container = upsetContainerRef.current
        const containerHeight = container ? container.clientHeight : 0

        let barHeight = idealBarHeight
        let matrixRowHeight = idealRowHeight

        if (containerHeight > 0) {
            const idealMatrixHeight = concepts.length * idealRowHeight
            const idealTotalHeight = margin.top + idealBarHeight + idealMatrixHeight + margin.bottom

            if (idealTotalHeight > containerHeight) {
                const availableHeight = Math.max(containerHeight - margin.top - margin.bottom, 0)
                const heightScale = availableHeight / (idealBarHeight + idealMatrixHeight)

                barHeight = Math.max(idealBarHeight * heightScale, MIN_BAR_HEIGHT)
                matrixRowHeight = Math.max(idealRowHeight * heightScale, MIN_ROW_HEIGHT)
            }
        }

        const matrixHeight = concepts.length * matrixRowHeight
        const totalHeight = margin.top + barHeight + matrixHeight + margin.bottom
        const leftPanelWidth = margin.left

        const totalColumnWidth = upsets.length * columnWidth + (upsets.length - 1) * columnGap
        const rightContentWidth = yAxisGap + totalColumnWidth + margin.right

        d3.select('#upset-left-svg').attr('width', leftPanelWidth).attr('height', totalHeight)
        d3.select('#upset-right-svg').attr('width', rightContentWidth).attr('height', totalHeight)

        const setXScale = d3.scaleLinear().domain([0, maxSetTotal]).range([0, setWidth])
        const setYScale = d3.scaleBand().domain(concepts).range([0, matrixHeight]).padding(0.2)

        const xScale = d3.scaleBand()
            .domain(d3.range(upsets.length))
            .range([yAxisGap, totalColumnWidth])
            .padding(0)

        const maxValue = d3.max(upsets, d => d[1])
        const yScale = d3.scaleLinear().domain([0, maxValue]).range([barHeight, 0])

        d3.select('#sets-layer')
            .attr('transform', `translate(${setGap + yAxisGap},${margin.top + barHeight})`)

        d3.select('#upsets-layer').attr('transform', `translate(0,${margin.top})`)
        d3.select('#types-layer').attr('transform', `translate(0,${margin.top + barHeight})`)

        const setSegments = setTotals.flatMap(d => {
            const individualWidth = setXScale(d.individual)
            const totalWidth = setXScale(d.total)
            return [
                {
                    concept: d.concept,
                    node: d.node,
                    type: 'individual',
                    x: setWidth - individualWidth,
                    width: individualWidth,
                    counts: d.individual 
                },
                {
                    concept: d.concept,
                    type: 'intersection',
                    x: setWidth - totalWidth,
                    width: totalWidth - individualWidth,
                    counts: d.total - d.individual
                }
            ]
        })

        d3.select('#sets-layer').selectAll('.set-bar')
            .data(setSegments, d => `${d.concept}-${d.type}`)
            .join('rect')
            .classed('set-bar btn', true)
            .attr('x', d => d.x)
            .attr('y', d => setYScale(d.concept))
            .attr('width', d => Math.max(d.width, 0))
            .attr('height', setYScale.bandwidth())
            .attr('stroke-width',1)
            .attr('stroke', d => d.type === 'individual' ? d.node.color : '#c9c9d5')
            .attr('fill', d => {
                if (d.type === 'individual') {
                    if (getConceptInfo(parseInt(d.concept.replace(/\D/g, "")))) {
                        if (!getConceptInfo(parseInt(d.concept.replace(/\D/g, ""))).standard_concept || (relationship === 'mappings' && selectedConceptMap.get(parseInt(d.concept.replace(/\D/g, "")))?.leaf)) {
                            const url = createLinePattern(parseInt(d.concept.replace(/\D/g, "")), d.node.color, '#upset-left-svg')
                            return url 
                        } else return d.node.color   
                    } else return d.node.color     
                } else return 'white'
                
            })
            // .attr('fill', d => d.type === 'individual' ? d.node.color : 'white')
            .on('mouseover',(e,d)=>{
                if (d.type === 'individual') showUpsetTooltip('enter',e,d.counts,'Individual counts') 
                else showUpsetTooltip('enter',e,d.counts,'Intersection counts') 
            })
            .on('mouseout',(e,d)=>{
                showUpsetTooltip('leave')
            })

        d3.select('#sets-layer').selectAll('.set-label')
            .data(setTotals, d => d.concept)
            .join('text')
            .classed('set-label num btn', true)
            .attr('x', setWidth + labelWidth)
            .attr('y', d => setYScale(d.concept) + setYScale.bandwidth() / 2)
            .attr('text-anchor', 'end')
            .attr('dominant-baseline', 'middle')
            .attr('font-weight',500)
            .attr('fill','#565867')
            .text(d => d.code)
            .on('mouseover',(e,d)=>{
                const el = e.currentTarget
                clearTimeout(el.__hoverTimeout__)
                el.__hoverTimeout__ = setTimeout(() => {
                    setHovered([d.name])
                    tooltipHover(d.node,'enter',e)
                }, 800)
            })
            .on('mouseout',(e,d)=>{
                clearTimeout(e.currentTarget.__hoverTimeout__)
                setHovered([])
                tooltipHover(d.node,'leave')
            })


        d3.select('#upsets-layer').selectAll('.grid-line')
            .data(yScale.ticks(5).filter(d => d > 0))
            .join('line')
            .classed('grid-line', true)
            .attr('x1', 0)
            .attr('x2', rightContentWidth)
            .attr('y1', d => yScale(d))
            .attr('y2', d => yScale(d))
            .attr('stroke', '#eeeef2')
            .attr('stroke-width', 1)

        const upsets_g = d3.select('#upsets-layer').selectAll('.upsets')
            .data(upsets, d => d[0])
            .join(enter => {
                const g = enter.append('g')
                    .classed('upsets', true)
                g.append('rect')
                    .classed('upset-hitbox btn', true)
                    .attr('fill', 'transparent')
                    .style('pointer-events', 'all')
                g.append('rect')
                    .classed('upset-bar', true)
                    .style('pointer-events', 'none')
                g.append('text')
                    .classed('upset-count num', true)
                    .attr('text-anchor', 'middle')
                    .style('font-size', '8px')
                    .style('fill','#1d1d23')
                    .style('pointer-events', 'none')
                return g
            })

        upsets_g.select('.upset-hitbox')
            .attr('x', d => xScale(sortedIndexMap.get(d[0])))
            .attr('y', d => yScale(d[1]) - 16)
            .attr('width', columnWidth)
            .attr('height', d => (barHeight - yScale(d[1])) + 16)
            .on('mouseover',(e,d)=>{
                upsetBarHoveredRef.current = true
                highlightUpset(d[0])
                const el = e.currentTarget
                el.__hoverTimeout__ = setTimeout(() => {
                    setHovered(d[0].split('-').map(s => Number(s.replace(/[^0-9]/g, ''))))
                }, 800)
            })
            .on('mouseout',(e,d)=>{
                clearTimeout(e.currentTarget.__hoverTimeout__)
                upsetBarHoveredRef.current = false
                setHovered([])
                highlightUpset(null)
            })

        upsets_g.select('.upset-bar')
            .attr('x', d => xScale(sortedIndexMap.get(d[0])))
            .attr('y', d => yScale(d[1]))
            .attr('width', columnWidth)
            .attr('height', d => barHeight - yScale(d[1]))
            .attr('stroke', d => !d[0].includes('-') ? colorList[parseInt(d[0].replace(/\D/g, ""))] : '#c9c9d5')
            .attr('stroke-width',1)
            .attr('fill', d => {
                if (!d[0].includes('-')) {
                    if (getConceptInfo(parseInt(d[0].replace(/\D/g, "")))) {
                        if (!getConceptInfo(parseInt(d[0].replace(/\D/g, ""))).standard_concept || (relationship === 'mappings' && selectedConceptMap.get(parseInt(d[0].replace(/\D/g, "")))?.leaf)) {
                            const url = createLinePattern(parseInt(d[0].replace(/\D/g, "")), colorList[parseInt(d[0].replace(/\D/g, ""))], '#upset-right-svg')
                            return url 
                        } else return colorList[parseInt(d[0].replace(/\D/g, ""))]   
                    } else return colorList[parseInt(d[0].replace(/\D/g, ""))]     
                } else return 'white'
                
            })
            // .attr('fill', d => !d[0].includes('-') ? colorList[parseInt(d[0].replace(/\D/g, ""))] : 'white')

        upsets_g.select('.upset-count')
            .attr('x', d => xScale(sortedIndexMap.get(d[0])) + columnWidth / 2)
            .attr('y', d => yScale(d[1]) - 8)
            .text(d => abbreviateNumber(d[1]))


        const matrixData = sortedData.flatMap(d =>
            concepts.map(concept => ({ group: d.group, concept, active: d.group.split('-').includes(concept) }))
        )

        d3.select('#types-layer').selectAll('.matrix-dot')
            .data(matrixData, d => `${d.group}-${d.concept}`)
            .join('circle')
            .classed('matrix-dot', true)
            .attr('cx', d => xScale(sortedIndexMap.get(d.group)) + columnWidth / 2)
            .attr('cy', d => setYScale(d.concept) + setYScale.bandwidth() / 2)
            .attr('r', 6)
            .attr('fill', d => colorList[parseInt(d.concept.replace(/\D/g, ""))])
            .attr('opacity', d => d.active ? 1 : 0.15)

        const intersectionLines = sortedData
            .filter(d => d.group.split('-').length > 1)
            .map(d => {
                const c = d.group.split('-')
                const ys = c.map(concept => setYScale(concept) + setYScale.bandwidth() / 2)
                return {
                    group: d.group,
                    y1: d3.min(ys),
                    y2: d3.max(ys)
                }
            })

        d3.select('#types-layer').selectAll('.intersection-line')
            .data(intersectionLines, d => d.group)
            .join('line')
            .classed('intersection-line', true)
            .attr('x1', d => xScale(sortedIndexMap.get(d.group)) + columnWidth / 2)
            .attr('x2', d => xScale(sortedIndexMap.get(d.group)) + columnWidth / 2)
            .attr('y1', d => d.y1)
            .attr('y2', d => d.y2)
            .attr('stroke', '#1d1d23')
            .attr('stroke-width',1.5)
            .attr('opacity', 0.5)

        upsetNaturalSizeRef.current = {
            leftWidth: leftPanelWidth,
            rightWidth: rightContentWidth,
            totalWidth: leftPanelWidth + rightContentWidth,
            height: totalHeight
        }

        layoutUpset()
    }
    function layoutUpset() {
        const container = upsetContainerRef.current
        const wrapper = upsetWrapperRef.current
        const scrollPanel = upsetScrollRef.current
        const natural = upsetNaturalSizeRef.current
        if (!container || !wrapper || !scrollPanel || !natural) return

        const containerWidth = container.clientWidth
        const containerHeight = container.clientHeight 

        const overflowing = natural.totalWidth > containerWidth
        setUpsetOverflowing(overflowing)

        wrapper.style.transformOrigin = '0 0'

        if (upsetZoomedOut) {
            const scale = Math.min(
                containerWidth / natural.totalWidth,
                containerHeight / natural.height,
                1
            )
            const scaledWidth = natural.totalWidth * scale
            const scaledHeight = natural.height * scale 
            const translateX = Math.max((containerWidth - scaledWidth) / 2, 0)
            const translateY = Math.max((containerHeight - scaledHeight) / 2, 0)

            wrapper.style.transform = `translate(${translateX}px, ${translateY}px) scale(${scale})`
            scrollPanel.style.overflowX = 'hidden'
            scrollPanel.style.width = `${natural.rightWidth}px`
            scrollPanel.scrollLeft = 0
        } else {
            wrapper.style.transform = 'translate(0px, 0px) scale(1)'
            const availableRightWidth = Math.max(containerWidth - natural.leftWidth, 0)
            scrollPanel.style.overflowX = overflowing ? 'scroll' : 'hidden'
            scrollPanel.style.width = `${availableRightWidth}px`
        }

        updateUpsetScrollHints()
    }
    function updateUpsetScrollHints() {
        const scrollPanel = upsetScrollRef.current
        if (!scrollPanel || upsetZoomedOut) {
            setShowLeftHint(false)
            setShowRightHint(false)
            return
        }
        const { scrollLeft, scrollWidth, clientWidth } = scrollPanel
        setShowLeftHint(scrollLeft > 2)
        setShowRightHint(scrollLeft + clientWidth < scrollWidth - 2)
    }
    function drawTimePlot(data, scaleX, scaleY) {
        const svg = d3.select('#graph')
        const height = scaleY.range()[0]
        const [minYear, maxYear] = scaleX.domain()

        // the stacked-area layers aren't used in this mode
        d3.select('#graph-stack').selectAll('*').remove()
        d3.select('#graph-line').selectAll('*').remove()

        // layer for the time plot (created once)
        let layer = svg.select('#graph-plot')
        if (layer.empty()) layer = svg.append('g').attr('id', 'graph-plot')

        // tagged_concept_id like '312950S' -> 312950, same parsing used in drawUpset
        const points = data
            .filter(d => d.calendar_year >= minYear && d.calendar_year <= maxYear && d.observed_persons_counts > 0)
            .map(d => {
                const id = parseInt(String(d.tagged_concept_id).replace(/\D/g, ''))
                return {
                    key: `${d.tagged_concept_id}-${d.calendar_year}`,
                    id,
                    year: d.calendar_year,
                    value: d.person_counts / d.observed_persons_counts,
                    person_counts: d.person_counts,
                    observed: d.observed_persons_counts
                }
            })
        const years = [...new Set(points.map(p => p.year))]

        // one vertical line per year, from the baseline up to that year's highest dot
        // one vertical line per year, from that year's lowest dot to its highest dot
        const yearRange = Array.from(
            d3.rollup(
                points,
                v => ({ min: d3.min(v, p => p.value), max: d3.max(v, p => p.value) }),
                p => p.year
            ),
            ([year, r]) => ({ year, min: r.min, max: r.max })
        )

        const lineLayer = layer.selectAll('g.plot-lines').data([null]).join('g').attr('class', 'plot-lines')
        lineLayer.selectAll('line.year-line')
            .data(yearRange, d => d.year)
            .join(
                enter => enter.append('line')
                    .classed('year-line', true)
                    .attr('stroke', '#c9c9d5')
                    .attr('stroke-width', 1)
                    .attr('x1', d => scaleX(d.year))
                    .attr('x2', d => scaleX(d.year))
                    .attr('y1', height)
                    .attr('y2', height)
                    .call(sel => sel.transition().duration(500).ease(d3.easeCubicOut)
                        .attr('y1', d => scaleY(d.max))
                        .attr('y2', d => scaleY(d.min))),
                update => update
                    .call(sel => sel.transition().duration(500)
                        .attr('x1', d => scaleX(d.year))
                        .attr('x2', d => scaleX(d.year))
                        .attr('y1', d => scaleY(d.max))
                        .attr('y2', d => scaleY(d.min))),
                exit => exit.remove()
            )

        // connector line for one concept, drawn beneath the dots
        const connector = d3.line()
            .x(p => scaleX(p.year))
            .y(p => scaleY(p.value))

        // always-visible faint connector per concept (colour mixed with white), under the dots;
        // the hovered concept's full-colour connector is drawn on top of it in showConnector
        const PLOT_FAINT_LINE_WHITE = 0.85 // how much white is mixed into the faint lines (0-1)
        const conceptLines = Array.from(d3.group(points, p => p.id), ([id, pts]) => ({
            id,
            pts: [...pts].sort((a, b) => a.year - b.year)
        })).filter(d => d.pts.length > 1)
        const baseLineLayer = layer.selectAll('g.plot-base-connectors').data([null]).join('g').attr('class', 'plot-base-connectors')
        baseLineLayer.selectAll('path.plot-base-connector')
            .data(conceptLines, d => d.id)
            .join(
                enter => enter.append('path')
                    .classed('plot-base-connector', true)
                    .attr('fill', 'none')
                    .attr('stroke-width', 1.5)
                    .style('pointer-events', 'none')
                    .attr('d', d => connector(d.pts))
                    .attr('opacity', 0)
                    .call(sel => sel.transition().duration(500).ease(d3.easeCubicOut).attr('opacity', 1)),
                update => update
                    .call(sel => sel.transition().duration(500).attr('d', d => connector(d.pts))),
                exit => exit.remove()
            )
            .attr('stroke', d => d3.interpolateRgb(colorList[d.id], '#fff')(PLOT_FAINT_LINE_WHITE))

        function showConnector(id, activePoint) {
            const pts = points
                .filter(p => p.id === id)
                .sort((a, b) => a.year - b.year);

            const dots = layer.select('g.plot-dots');

            // connector line now lives inside the dot layer
            dots.selectAll('path.plot-connector')
                .data(pts.length > 1 ? [pts] : [])
                .join(enter => enter.append('path')
                    .attr('class', 'plot-connector')
                    .attr('fill', 'none')
                    .attr('stroke-width', 1.5)
                    .style('pointer-events', 'none'))
                .attr('stroke', colorList[id])
                .attr('opacity', 1)   // full colour on hover, over the faint always-on line
                .attr('d', connector);

            // paint order: other dots < line < hovered concept's dots
            dots.select('path.plot-connector').raise();
            dots.selectAll('circle.plot-dot').filter(d => d.id === id).raise();

            // value label only for the hovered point (unchanged)
            const labelPts = activePoint ? [activePoint] : [];

            // lives at the top level of #graph (not in the plot layer) so it can sit above the annotation icons
            const labels = d3.select('#graph').selectAll('g.plot-value-labels')
                .data([labelPts])
                .join('g')
                .attr('class', 'plot-value-labels num')
                .style('pointer-events', 'none')
                .raise();

            labels.selectAll('text')
                .data(labelPts, d => d.key)
                .join('text')
                .attr('x', d => scaleX(d.year))
                .attr('y', d => scaleY(d.value) - 9)
                .attr('text-anchor', 'middle')
                .attr('fill', '#565867')
                .text(d => d.value.toFixed(6));
        }

        function hideConnector() {
            layer.selectAll('path.plot-connector').remove();
            d3.select('#graph').selectAll('g.plot-value-labels').remove();
        }

        const hitLayer = layer.selectAll('g.plot-hit').data([null]).join('g').attr('class', 'plot-hit')
        const dotLayer = layer.selectAll('g.plot-dots').data([null]).join('g').attr('class', 'plot-dots')

        // visible dots: purely visual, no mouse events
        dotLayer.selectAll('circle.plot-dot')
            .data(points, d => d.key)
            .join(
                enter => enter.append('circle')
                    .classed('plot-dot', true)
                    .attr('r', 4)
                    .attr('cx', d => scaleX(d.year))
                    .attr('cy', height)
                    .attr('stroke', 'white')
                    .attr('stroke-width', 1)
                    .style('pointer-events', 'none')
                    .attr('fill', d => hovered.length > 0 && !hovered.includes(d.id) ? d3.interpolateRgb(colorList[d.id], '#fff')(0.8) : colorList[d.id])
                    .call(sel => sel.transition().duration(500).ease(d3.easeCubicOut)
                        .attr('cy', d => scaleY(d.value))),
                update => update
                    .call(sel => sel.transition().duration(500)
                        .attr('cx', d => scaleX(d.year))
                        .attr('cy', d => scaleY(d.value)))
                    .call(sel => sel.transition('fill').duration(200)
                        .attr('fill', d => hovered.length > 0 && !hovered.includes(d.id) ? d3.interpolateRgb(colorList[d.id], '#fff')(0.8) : colorList[d.id])),
                exit => exit.remove()
                )

        // hit circles: larger, transparent, and they carry the mouse events
        hitLayer.selectAll('circle.plot-hit-dot')
            .data(points, d => d.key)
            .join(
                enter => enter.append('circle')
                    .classed('plot-hit-dot btn', true)
                    .attr('r', 10)
                    .attr('cx', d => scaleX(d.year))
                    .attr('cy', height)
                    .attr('fill', 'transparent')
                    .style('pointer-events', 'all')
                    .call(sel => sel.transition().duration(500).ease(d3.easeCubicOut)
                        .attr('cy', d => scaleY(d.value))),
                update => update
                    .call(sel => sel.transition().duration(500)
                        .attr('cx', d => scaleX(d.year))
                        .attr('cy', d => scaleY(d.value))),
                exit => exit.remove()
            )
            .on('mouseover', (e, d) => {
                const node = allNodesMap.get(d.id);
                const el = e.currentTarget;

                // always hide the annotation tooltip directly: a redraw can reset annotationYearRef
                // while the tooltip is still visible, which would make updateAnnotationForYear(null) a no-op
                plotDotHoveredRef.current = true
                annotationYearRef.current = null
                d3.select('#graph').selectAll('.annotation-icon').classed('active', false)
                showAnnotationTooltip('leave')
                clearTimeout(el.hoverStateTimeout);

                el.hoverStateTimeout = setTimeout(() => {
                    hoveredPointKey.current = d.key;
                    setHovered([d.id]);
                    showConnector(d.id, d);

                    if (node) {
                        showTooltipPreview(node, e);
                    }
                }, 800);
            })
            .on('mouseout', (e, d) => {
                clearTimeout(e.currentTarget.hoverStateTimeout);

                plotDotHoveredRef.current = false
                hoveredPointKey.current = null;
                setHovered([]);
                hideConnector();

                scheduleHide();
            })

        if (hovered.length === 1) {
            const active = points.find(p => p.key === hoveredPointKey.current && p.id === hovered[0])
            showConnector(hovered[0], active)
        }
        else hideConnector()
    }
    function drawGraph(rollup, scaleX, scaleY, panels = null, width = 0, height = 0) {
        d3.select('#graph-plot').remove()
        d3.select('#graph').selectAll('g.plot-value-labels').remove()
        const areaFill = d => {
            if (getConceptInfo(d.key)) {
                if (!getConceptInfo(d.key).standard_concept || (relationship === 'mappings' && selectedConceptMap.get(d.key)?.leaf)) {
                    return createLinePattern(d.key, colorList[d.key])
                } else return colorList[d.key]
            } else return colorList[d.key]
        }
        const onAreaOver = function (e, d) {
            const node = allNodesMap.get(d.key)
            const el = e.currentTarget
            el.hoverStateTimeout = setTimeout(() => {
                setHovered([d.key])
                tooltipHover(node, 'enter', e)
            }, 800)
        }
        const onAreaOut = function (e, d) {
            const node = allNodesMap.get(d.key)
            clearTimeout(e.currentTarget.hoverStateTimeout)
            setHovered([])
            tooltipHover(node, "leave", e)
        }
        // draw a stacked area into a container (the single chart, or one split panel)
        function updateStack(container, stackedData, sy, clipUrl) {
            const area = d3.area().x(d => scaleX(d.data.year)).y0(d => sy(d[0])).y1(d => sy(d[1]))
            const flat = d3.area().x(d => scaleX(d.data.year)).y0(() => sy(0)).y1(() => sy(0))
            container.selectAll('.areas').interrupt()
            container.selectAll('.areas').data(stackedData, d => d.key)
            .join(enter => {
                const geometry = enter.append('g')
                    .classed('areas',true)
                    .attr("clip-path", clipUrl)
                    .lower()
                geometry.append("path")
                    .classed("area-path", true)
                    .attr("cursor", "pointer")
                    .attr("id", d => "area-" + d.key)
                    .attr('fill', areaFill)
                    .style("transition", "0.5s all")
                    .transition()
                    .duration(500)
                    .ease(d3.easeCubicOut)
                    .attr("d", area)
                    .attr('opacity', d => hovered.length > 0 && !hovered.includes(d.key) ? 0.2 : 1)
                geometry.append("path")
                    .classed("area-path-background", true)
                    .attr("cursor", "pointer")
                    .attr("id", d => "area-background-" + d.key)
                    .on("mouseover", onAreaOver)
                    .on("mouseout", onAreaOut)
                    .style("fill", "transparent")
                    .style("transition", "0.5s all")
                    .transition()
                    .duration(500)
                    .ease(d3.easeCubicOut)
                    .attr("d", area)
            },update => {
                update.attr("clip-path", clipUrl)
                update.select('.area-path')
                    .attr("d", flat)
                    .transition()
                    .attr('opacity', d => hovered.length > 0 && !hovered.includes(d.key) ? 0.2 : 1)
                    .attr("d", area)
                    .attr('fill', areaFill)
                update.select('.area-path-background')
                    .on("mouseover", onAreaOver)
                    .on("mouseout", onAreaOut)
                    .attr("d", flat)
                    .transition()
                    .attr("d", area)
            },exit => exit.remove())
        }
        // draw a total descendant count line into a container
        function updateRootLine(container, lineData, sy, clipUrl) {
            const line = d3.line().x(d => scaleX(d[0])).y(d => sy(d[1]))
            const lines = container.selectAll(".lines").data([lineData])
            const linesEnter = lines.enter()
                .append("g")
                .classed("lines", true)
                .raise()
            linesEnter.append("path")
                .classed("line-path-graph", true)
                .attr("cursor", "pointer")
                .attr("stroke-width", 2)
                .style("stroke", "black")
                .style("fill", "none")
            linesEnter.append("path")
                .classed("line-path-graph-background", true)
                .attr("cursor", "pointer")
                .attr("stroke-width", 8)
                .style("stroke", "transparent")
                .style("fill", "none")
            const merged = lines.merge(linesEnter).attr("clip-path", clipUrl)
            merged.select(".line-path-graph").transition().attr("d", line)
            merged.select(".line-path-graph-background").transition().attr("d", line)
            lines.exit().remove()
        }
        const stackFor = keys => d3.stack()
            .keys(keys)
            .order(stackOrder === 'size' ? d3.stackOrderDescending : d3.stackOrderNone)
            .value((d, key) => d[key] ?? 0)
            (rollup)

        if (!panels) {
            // ONE CHART
            d3.select('#graph').selectAll('g.graph-panels').remove()
            updateStack(d3.select("#graph-stack"), stackFor(selectedConcepts.map(c => c.name)), scaleY, "url(#clip)")
            if (showRootLine) updateRootLine(d3.select("#graph-line"), rootLine, scaleY, "url(#clip)")
            else d3.select('#graph-line').selectAll('.lines').remove()
        } else {
            // SPLIT: one panel per group of similar-sized hierarchies, stacked vertically, each with its own y-axis
            d3.select("#graph-stack").selectAll('*').remove()
            d3.select('#graph-line').selectAll('.lines').remove()
            const panelLayer = d3.select('#graph').selectAll('g.graph-panels').data([null]).join('g').attr('class', 'graph-panels')
            panelLayer.lower()
            const panelSel = panelLayer.selectAll('g.graph-panel').data(panels, p => p.id)
                .join(enter => {
                    const g = enter.append('g').attr('class', 'graph-panel')
                    g.append('clipPath').attr('id', p => 'clip-' + p.id).append('rect').attr('x', 0).attr('y', 0)
                    g.append('g').attr('class', 'axis-grid panel-grid')
                    g.append('g').attr('class', 'axis num panel-y')
                    g.append('line').attr('class', 'panel-base')
                    g.append('g').attr('class', 'panel-stack')
                    g.append('g').attr('class', 'panel-line')
                    g.append('text').attr('class', 'panel-label')
                    return g
                })
                .attr('transform', p => `translate(0,${p.y})`)
            panelSel.each(function (p) {
                const g = d3.select(this)
                const sy = d3.scaleLinear().domain([0, p.maxY * 1.05 || 1]).range([p.h, 0])
                const clipUrl = `url(#clip-${p.id})`
                g.select('clipPath rect').attr('width', width).attr('height', p.h)
                g.select('.panel-grid').call(d3.axisLeft(sy).tickSize(-width).tickFormat('').ticks(3).tickSizeOuter(0))
                g.select('.panel-y').call(d3.axisLeft(sy).ticks(3).tickSizeOuter(0).tickFormat(d3.format('~s')))
                g.select('.panel-base').attr('x1', 0).attr('x2', width).attr('y1', p.h).attr('y2', p.h)
                const label = g.select('.panel-label').attr('x', 0).attr('y', -6)
                label.selectAll('tspan').remove()
                p.labelParts.forEach((part, i) => {
                    if (i > 0) label.append('tspan').text(',  ')
                    label.append('tspan').attr('class', 'panel-label-name').text(part.name)
                    if (part.code) label.append('tspan').attr('class', 'panel-label-code num').attr('dx', 5).text(part.code)
                })
                if (p.labelMore) label.append('tspan').attr('dx', 5).text('+' + p.labelMore)
                updateStack(g.select('.panel-stack'), stackFor(p.keys), sy, clipUrl)
                if (showRootLine) updateRootLine(g.select('.panel-line'), p.line, sy, clipUrl)
                else g.select('.panel-line').selectAll('.lines').remove()
            })
        }
        d3.select("#graph-viz").raise()
    }
    function drawHistogram(data, scaleX, scaleY, concepts) {
        const graph = d3.select("#histogram .chart-content");
        // graph.selectAll(".histogram-bars, .histogram-hover-labels").remove();
        graph.selectAll(".histogram-hover-labels").remove();
        let bars = graph.select("g.histogram-bars");
        if (bars.empty()) bars = graph.append("g").attr("class", "histogram-bars");
        let activeBucket = hoveredBucket.current;

        const buckets = scaleX.domain();
        const bucketTotals = new Map();

        const groupedData = buckets.map(bucket => {
            const row = { bucket };

            concepts.forEach(concept => {
                row[concept] = d3.sum(
                    data.filter(d =>
                        d.measured_value_bucket === bucket &&
                        d.tagged_conceptid === concept
                    ),
                    d => +d.n_events
                );
            });

            bucketTotals.set(bucket, row);
            return row;
        });

        const stackedData = d3.stack()
            .keys(concepts)(groupedData);

        // All stacked segments, including their exact values.
        const segments = stackedData.flatMap(series =>
            series.map(d => ({
                bucket: d.data.bucket,
                concept: series.key,
                id: parseInt(series.key.replace(/\D/g, "")),
                value: d.data[series.key],
                y0: d[0],
                y1: d[1]
            }))
        ).filter(d => d.value > 0);

        const rects = bars.selectAll("rect.histogram-segment")
            .data(segments, d => `${d.bucket}-${d.concept}`)
            .join(
                enter => enter.append("rect").attr("class", "histogram-segment btn"),
                update => update,
                exit => exit.remove()
            )
            .attr("data-bucket", d => d.bucket)
            .attr("x", d => scaleX(d.bucket))
            .attr("y", d => scaleY(d.y1))
            .attr("width", scaleX.bandwidth())
            .attr("height", d => Math.max(0, scaleY(d.y0) - scaleY(d.y1)))
            .attr('fill', d => {
                const info = getConceptInfo(d.id)
                if (info) {
                    if (!info.standard_concept || (relationship === 'mappings' && selectedConceptMap.get(d.id)?.leaf)) {
                        return createLinePattern(d.id, colorList[d.id], '#histogram')  
                    }
                }
                return createTopGradient(d.id, colorList[d.id], '#histogram')
            })
            // .attr("fill", d => colorList[d.id])
            .attr("stroke", "none");

        function updateHighlight() {
            rects
                .attr("opacity", d => {
                    if (activeBucket !== null) {
                        return d.bucket === activeBucket ? 1 : 0.2;
                    }

                    return hovered.length > 0 && !hovered.includes(d.id)
                        ? 0.2
                        : 1;
                })
                .attr("stroke", d =>
                    activeBucket !== null && d.bucket === activeBucket
                        ? "white"
                        : "none"
                )
                .attr("stroke-width", 0.75);
        }

        // Draw exact-value labels, separated with a force simulation.
        function showBucketLabels(bucket) {
            graph.selectAll(".histogram-hover-labels").remove();

            const bucketSegments = segments.filter(d => d.bucket === bucket);

            if (!bucketSegments.length) return;

            const labelWidth = 60; // Approximate maximum label width
            const gap = 5;

            const barX = scaleX(bucket);
            const barWidth = scaleX.bandwidth();
            const plotWidth = +graph.node().getBoundingClientRect().width;

            // If there's insufficient room on the right, put labels on the left
            const placeLeft = barX + barWidth + gap + labelWidth > plotWidth;

            const labels = bucketSegments.map(d => ({
                ...d,
                targetY: (scaleY(d.y0) + scaleY(d.y1)) / 2,
                x: placeLeft
                    ? barX - gap
                    : barX + barWidth + gap,
                y: (scaleY(d.y0) + scaleY(d.y1)) / 2,
                placeLeft
            }));

            const labelLayer = graph.append("g")
                .attr("class", "histogram-hover-labels num")
                .style("pointer-events", "none");

            const labelGroups = labelLayer.selectAll("g.value-label")
                .data(labels)
                .join("g")
                .attr("class", "value-label");

            // Connector from each segment's center to its label.
            labelGroups.append("line")
                .attr("stroke", d => colorList[d.id])
                .attr("stroke-width", 1)
                .attr("opacity", 0.9);

            // background pill, sized after the text is measured
            labelGroups.append("rect")
                .attr("class", "value-label-bg")
                .attr("fill", "white")
                .attr("fill-opacity", 0.8)
                .attr("rx", 3)
                .attr("ry", 3);

            labelGroups.append("text")
                .text(d => d.value)
                .attr("font-size", 11)
                .attr("dominant-baseline", "middle")
                .attr("fill", "currentColor")
                .attr("stroke", "none");

            // Use the actual rendered text width to size the backgrounds.
            labelGroups.each(function(d) {
                d.labelWidth = this.querySelector("text").getComputedTextLength();
            });

            const yRange = scaleY.range();
            const labelHeight = 13;
            const halfLabel = labelHeight / 2;

            // Keep labels within the plot's vertical range.
            const minY = Math.min(...yRange) + halfLabel;
            const maxY = Math.max(...yRange) - halfLabel;

            labels.forEach(d => {
                d.targetY = Math.max(minY, Math.min(maxY, d.targetY));
                d.y = d.targetY;
            });

            const simulation = d3.forceSimulation(labels)
                .force("y", d3.forceY(d => d.targetY).strength(0.9))
                .force("x", d3.forceX(d => d.x).strength(0.8))
                .force("collide", d3.forceCollide(labelHeight))
                .stop();

            // Run synchronously so labels are separated before being drawn.
            for (let i = 0; i < 120; i++) simulation.tick();

            labels.forEach(d => {
                d.y = Math.max(minY, Math.min(maxY, d.y));
            });

            labelGroups
                .attr("transform", d => `translate(${d.x},${d.y})`);

            labelGroups.select("line")
                .attr("x1", d => scaleX(bucket) - d.x + scaleX.bandwidth())
                .attr("y1", d => d.targetY - d.y)
                .attr("x2", -3)
                .attr("y2", 0);

            labelGroups.select("text")
                .attr("x", d => d.placeLeft ? 0 : 0)
                .attr("y", 0)
                .attr("text-anchor", d => d.placeLeft ? "end" : "start");

            const padX = 3, padY = 1;

            labelGroups.select("text")
                .attr("x", d => d.placeLeft ? -padX : padX)
                .attr("y", 0)
                .attr("text-anchor", d => d.placeLeft ? "end" : "start");

            labelGroups.select("rect.value-label-bg")
                .attr("width", d => d.labelWidth + padX * 2)
                .attr("height", labelHeight + padY * 2)
                .attr("x", d => d.placeLeft ? -(d.labelWidth + padX * 2) : 0)
                .attr("y", -(labelHeight / 2) - padY);
        }

        rects
            .on("mouseover", (e, d) => {
                activeBucket = d.bucket;
                const el = e.currentTarget;
                clearTimeout(el.hoverStateTimeout);
                el.hoverStateTimeout = setTimeout(() => {
                    hoveredBucket.current = d.bucket;
                    updateHighlight();
                    showBucketLabels(d.bucket);
                    const node = allNodesMap.get(d.id);
                    setHovered([d.id]);
                    setGraphHover(true)
                    if (node) showTooltipPreview(node, e);
                }, 800);
            })
            .on("mouseout", (e, d) => {
                clearTimeout(e.currentTarget.hoverStateTimeout);
                const nextRect = e.relatedTarget?.closest?.("rect.histogram-segment");
                if (nextRect && nextRect.dataset.bucket === String(d.bucket)) return;
                activeBucket = null;
                hoveredBucket.current = null;
                graph.selectAll(".histogram-hover-labels").remove();
                updateHighlight();
                setHovered([]);
                setGraphHover(false)
                scheduleHide();
            });

        updateHighlight();
        if (hovered.length > 0 && activeBucket !== null) showBucketLabels(activeBucket);
    }
    function drawHistogramRuler(scaleX, innerWidth, innerHeight) {
        const chart = d3.select("#histogram .chart-content")
        const buckets = scaleX.domain()
        const step = scaleX.step()
        const bw = scaleX.bandwidth()
        const firstCenter = scaleX(buckets[0]) + bw / 2

        const ruler = chart.selectAll(".hist-ruler")
            .data([null])
            .join("g")
            .attr("class", "hist-ruler")
            .style("display", "none")
            .style("pointer-events", "none")

        ruler.selectAll(".hist-ruler-band")
            .data([null])
            .join("rect")
            .attr("class", "hist-ruler-band")
            .attr("y", 0)
            .attr("height", innerHeight)
            .attr("width", bw)
            .attr("fill", "none")
            .attr("opacity", 0.15)

        ruler.selectAll(".hist-ruler-line")
            .data([null])
            .join("line")
            .attr("class", "hist-ruler-line")
            .attr("y1", 0)
            .attr("y2", innerHeight)
            .attr("stroke", "#a0a0b6")
            .attr("stroke-width", 1)
            .attr("stroke-dasharray", "3,3")

        ruler.selectAll(".hist-ruler-label")
            .data([null])
            .join("text")
            .attr("class", "hist-ruler-label")
            .attr("y", -8)
            .attr("text-anchor", "middle")
            .attr("font-size", "11px")
            .attr("fill", "#565867")

        const hide = () => ruler.style("display", "none")

        chart
            .on("mousemove.ruler", function (e) {
                const [x, y] = d3.pointer(e, this)
                if (x < 0 || x > innerWidth || y < 0 || y > innerHeight) return hide()

                const i = Math.max(0, Math.min(buckets.length - 1, Math.round((x - firstCenter) / step)))
                const cx = scaleX(buckets[i]) + bw / 2

                ruler.style("display", null)
                ruler.select(".hist-ruler-band").attr("x", cx - bw / 2)
                ruler.select(".hist-ruler-line").attr("x1", cx).attr("x2", cx)

                const label = ruler.select(".hist-ruler-label").text(buckets[i])
                const labelWidth = label.node().getComputedTextLength()
                const labelX = Math.max(labelWidth / 2, Math.min(innerWidth - labelWidth / 2, cx))
                label.attr("x", labelX)
            })
            .on("mouseleave.ruler", hide)

        ruler.raise()
    }
    // show upset tooltip
    function showUpsetTooltip(mode,event=null,value=null,name=null) {
        if (mode === 'enter') {
            d3.select('#upset-value').html(value)
            d3.select('#upset-name').html(name)
            d3.select("#upset-tooltip")
                .style('left', function() {
                    const gap = 5
                    const w = document.getElementById('upset-tooltip').clientWidth
                    if (event.x + w > window.innerWidth) return (event.x - w - gap + 'px')
                    else return (event.x + gap + 'px')    
                })
                .style('top', function() {
                    const gap = 5
                    const h = document.getElementById('upset-tooltip').clientHeight
                    if (event.y + h > window.innerHeight) return (event.y - h - gap + 'px')  
                    else return (event.y + gap + 'px')
                })
                .transition().style('opacity',1)
        } else {
            d3.select("#upset-tooltip").transition().style('opacity',0)     
        }
    }
    // show annotation tooltip
    function showAnnotationTooltip(mode,event=null,value=null,name=null) {
        if (mode === 'enter' && plotDotHoveredRef.current) mode = 'leave'   // never over a time plot dot
        if (mode === 'enter') {
            const html = 'Start of ' + name.map(e => e.key).join("<br/>")
            d3.select('#annotation-value').html(value)
            d3.select('#annotation-name').html(html)
            d3.select("#annotation-tooltip")
                .style('left', function() {
                    const gap = 5
                    const w = document.getElementById('annotation-tooltip').clientWidth
                    if (event.x + w > window.innerWidth) return (event.x - w - gap + 'px')
                    else return (event.x + gap + 'px')    
                })
                .style('top', function() {
                    const gap = 5
                    const h = document.getElementById('annotation-tooltip').clientHeight
                    if (event.y + h > window.innerHeight) return (event.y - h - gap + 'px')  
                    else return (event.y + gap + 'px')
                })
                .transition().style('opacity',1)
        } else {
            d3.select("#annotation-tooltip").transition().style('opacity',0)     
        }
    }
    // draw annotations
    const ANNOTATION_ICON_SIZE = 14
    const ANNOTATION_ICON_Y = -10  // vertical offset of the annotation icons (negative = higher)
    function drawAnnotations(scaleX,height) {
        const filteredAnnotations = annotations.filter(a => a.year >= extent[0] && a.year <= extent[1])
        // one marker per year; the tooltip lists every event in that year
        const annotationData = Array.from(d3.group(filteredAnnotations, d => d.year), ([year, events]) => ({ year, events }))

        // dashed lines sit beneath the chart
        d3.select('#graph')
            .selectAll(".annotation")
            .data(annotationData, d => d.year)
            .join(enter => enter.append("g").attr("class", "annotation").call(g => g.append("line")))
            .select("line")
            .attr('x1', d => scaleX(d.year))
            .attr('x2', d => scaleX(d.year))
            .attr('y1', ANNOTATION_ICON_Y + ANNOTATION_ICON_SIZE)
            .attr('y2', height - 5)
            .attr('stroke','#a0a0b6')
            .attr('stroke-width',1)
            .attr("stroke-dasharray", "3,3")

        // info icons at the top of each line, kept in their own layer so they can sit above the chart and ruler
        d3.select('#graph')
            .selectAll(".annotation-icon")
            .data(annotationData, d => d.year)
            .join(enter => {
                const g = enter.append("g")
                    .attr("class", "annotation-icon btn")
                // transparent hit area so the gaps around the glyph still count as hovering it
                g.append("rect")
                    .attr("x", -ANNOTATION_ICON_SIZE / 2 - 3)
                    .attr("y", -3)
                    .attr("width", ANNOTATION_ICON_SIZE + 6)
                    .attr("height", ANNOTATION_ICON_SIZE + 6)
                    .attr("fill", "transparent")
                // white disc behind the ring so the icon reads over the chart and the dashed line
                g.append("circle")
                    .attr("cx", 0)
                    .attr("cy", ANNOTATION_ICON_SIZE / 2)
                    .attr("r", ANNOTATION_ICON_SIZE * 0.4)
                    .attr("fill", "white")
                // the outlined info icon (components/infoIcon.jsx), full opacity, same look on hover
                g.append(() => createInfoIconNode())
                    .attr("x", -ANNOTATION_ICON_SIZE / 2)
                    .attr("y", 0)
                    .attr("width", ANNOTATION_ICON_SIZE)
                    .attr("height", ANNOTATION_ICON_SIZE)
                    .style("color", "#565867")
                return g
            })
            .attr("transform", d => `translate(${scaleX(d.year)},${ANNOTATION_ICON_Y})`)
            .classed("active", false)
        // hovering the icon is handled by the ruler (it snaps to this year), see updateAnnotationForYear
    }
    // show/hide the annotation tooltip for the year the ruler is on
    function updateAnnotationForYear(year) {
        if (annotationYearRef.current === year) return
        annotationYearRef.current = year
        const icons = d3.select('#graph').selectAll(".annotation-icon")
        icons.classed("active", false)
        const icon = icons.filter(d => d.year === year)
        if (year === null || icon.empty()) {
            showAnnotationTooltip('leave')
            return
        }
        icon.classed("active", true)
        const rect = icon.node().getBoundingClientRect()
        const d = icon.datum()
        showAnnotationTooltip('enter', { x: rect.right, y: rect.bottom }, d.year, d.events)
    }
    // FUNCTIONS
    const resetZoom = (e) => {
        if (e) {
            e.preventDefault()
            e.stopPropagation()    
        }
        if (d3.select("#zoomUI").nodes().length === 0) {
            let newExtent = d3.extent(selectedConcepts.map(d => d.data.code_counts).flat().map(d => d.calendar_year))
            if (!newExtent[0] || !newExtent[1]) newExtent = d3.extent(rootLine, d => d[0])
            setExtent(newExtent)
            setYearSelection(null)
            d3.select("#zoomUI").remove()
            zooming = false
            setZoomed(false)
        }
    }
    function updateRuler(x, scaleX, extent, height) {
        const year = Math.round(scaleX.invert(x))
        const clampedYear = Math.max(extent[0], Math.min(extent[1], year))
        const snappedX = scaleX(clampedYear)

        const rulerSel = d3.select("#graph").select(".hover-ruler")
        rulerSel.style("display", null)
            .attr("transform", `translate(${snappedX},0)`)
        // 5px higher on years with an annotation icon
        const hasAnnotation = annotations.some(a => a.year === clampedYear)
        rulerSel.select(".ruler-label").text(clampedYear).attr("y", hasAnnotation ? -13 : -8)
        updateAnnotationForYear(plotDotHoveredRef.current ? null : clampedYear)
    }
    function hideRuler() {
        d3.select("#graph").select(".hover-ruler").style("display", "none")
        updateAnnotationForYear(null)
    }
    const parseBucket = b => {
        const toks = String(b).match(/[-+]?(?:inf(?:inity)?|\d+(?:\.\d+)?(?:e[+-]?\d+)?)/gi) || []
        const nums = toks.map(t => /inf/i.test(t) ? (t.startsWith('-') ? -Infinity : Infinity) : Number(t))
        return nums.length >= 2 ? { lo: nums[0], hi: nums[1] } : { lo: NaN, hi: NaN }
    }
    function drawAxes(scaleX, scaleY, width, height, ticks, xAxisType = "year") {
        const graph = xAxisType === 'year' ? d3.select("#graph") : d3.select("#histogram .chart-content")

        const yAxisGrid = d3.axisLeft(scaleY)
            .tickSize(-width)
            .tickFormat("")
            .ticks(5)
            .tickSizeOuter(0);

        graph.select(".axis-grid").call(yAxisGrid);

        let xAxis;

        if (xAxisType === "year") {
            xAxis = d3.axisBottom(scaleX)
                .tickSize(5)
                .ticks(ticks.two)
                .tickFormat(d3.format("d"))
                .tickSizeOuter(0)
                .tickPadding(9);
        } else {
            const bw = scaleX.bandwidth()
            const raw = scaleX.domain().map(b => ({ ...parseBucket(b), x: scaleX(b) }))

            const w = d3.median(raw.filter(p => Number.isFinite(p.lo) && Number.isFinite(p.hi)), p => p.hi - p.lo)

            const parsed = raw
                .map(p => ({
                    ...p,
                    lo: Number.isFinite(p.lo) ? p.lo : p.hi - w,   // open lower bucket
                    hi: Number.isFinite(p.hi) ? p.hi : p.lo + w    // open upper bucket
                }))
                .filter(p => Number.isFinite(p.lo) && Number.isFinite(p.hi))
                .sort((a, b) => a.lo - b.lo)

            const bounds = raw.flatMap(p => [p.lo, p.hi]).filter(Number.isFinite)
            const tMin = d3.min(bounds)
            const tMax = d3.max(bounds)

            if (parsed.length < 2 || !Number.isFinite(w)) {
                xAxis = d3.axisBottom(scaleX).tickSize(5).tickSizeOuter(0).tickPadding(8)
            } else {
                const first = parsed[0]
                const last = parsed[parsed.length - 1]

                const points = [
                    [first.lo, first.x],
                    ...parsed.map(p => [(p.lo + p.hi) / 2, p.x + bw / 2]),
                    [last.hi, last.x + bw]
                ]
                const valueScale = d3.scaleLinear()
                    .domain(points.map(p => p[0]))
                    .range(points.map(p => p[1]))

                xAxis = d3.axisBottom(valueScale)
                    .tickValues(d3.ticks(tMin, tMax, 10))
                    .tickFormat(d3.format("~g"))
                    .tickSize(5)
                    .tickSizeOuter(0)
                    .tickPadding(8)
            }
        }

        graph.select(".x")
            .attr("transform", `translate(0,${height})`)
            .call(xAxis);

        graph.select(".y")
            .call(d3.axisLeft(scaleY).ticks(5).tickSizeOuter(0));
    }
    function drawAxisLabels(innerWidth, innerHeight, chartMargin, xLabel, yLabel, xAxisType = 'year') {
        const chart = xAxisType === 'year' ? d3.select("#graph") : d3.select("#histogram .chart-content")

        chart.selectAll(".x-axis-label")
            .data([xLabel])
            .join("text")
            .attr("class", "x-axis-label selectedText")
            .attr("x", innerWidth / 2)
            .attr("y", innerHeight + chartMargin.bottom - 20)
            .attr("text-anchor", "middle")
            .attr("fill", "currentColor")
            .style("font-size", "10px")
            .text(d => d)

        chart.selectAll(".y-axis-label")
            .data([yLabel])
            .join("text")
            .attr("class", "y-axis-label selectedText")
            .attr("transform", "rotate(-90)")
            .attr("x", -innerHeight / 2)
            .attr("y", -chartMargin.left - 5)
            .attr("text-anchor", "middle")
            .attr("fill", "currentColor")
            .style("font-size", "10px")
            .text(d => d)
    }
    // get graph 
    function getGraph(rollup, width, height, ticks, type) {
        let maxY
        if (type === 'graph') {
            // x and y scales
            let maxRollup = d3.max(rollup, obj => Object.entries(obj).reduce((sum, [key, val]) => key !== 'year' ? sum + val : sum, 0))
            let maxRootLine = d3.max(rootLine, d => d[1])
            maxY = rollup.length > 0 ? showRootLine ? maxRollup > maxRootLine ? maxRollup : maxRootLine : maxRollup : maxRootLine
        } 
        if (type === 'plot') {
            const values = rollup.map(d => d.person_counts / d.observed_persons_counts)
            maxY = d3.max(values)
        }
        let scaleX = d3.scaleLinear().domain(extent).range([0, width])
        let scaleY = d3.scaleLinear().domain([0, maxY*1.05]).range([height, 0])
        drawAxes(scaleX, scaleY, width, height, ticks)

        // split record counts view: lay the panels out down the chart height (equal heights), each with its own max
        let panels = null
        if (type === 'graph' && splitPanels) {
            const LABEL_H = 16, GAP = 10
            const n = splitPanels.length
            const h = Math.max(30, (height - n * LABEL_H - (n - 1) * GAP) / n)
            panels = splitPanels.map((p, i) => {
                const line = showRootLine && rootLineFor ? rootLineFor(p.roots) : []
                const stackMax = d3.max(rollup, row => d3.sum(p.keys, k => row[k] ?? 0)) || 0
                const lineMax = showRootLine ? (d3.max(line, d => d[1]) || 0) : 0
                return { ...p, line, maxY: Math.max(stackMax, lineMax), h, y: LABEL_H + i * (h + LABEL_H + GAP) }
            })
            // the shared chart's own y-axis and grid aren't used in split view
            d3.select('#graph').select('.y').selectAll('*').remove()
            d3.select('#graph').select('.axis-grid').selectAll('*').remove()
        }

        const graphSvg = d3.select('#graph')
        const graphNode = graphSvg.node()

        // client coordinates -> svg user space, clamped to the plot area
        const svgX = (e) => {
            const pt = graphNode.createSVGPoint()
            pt.x = e.clientX
            pt.y = e.clientY
            const x = pt.matrixTransform(graphNode.getScreenCTM().inverse()).x
            return Math.max(0, Math.min(width, x))
        }

        // selection state (local to this draw, so it can't clash with ageBrush's x1/x2)
        let selStart = null
        let animationFrameId = null
        let rulerFrameId = null

        const updateSelectionRect = (xEnd) => {
            const a = Math.min(selStart, xEnd)
            const b = Math.max(selStart, xEnd)
            d3.select("#zoomUI").attr("x", a).attr("width", b - a)
        }

        const finishSelection = (e) => {
            if (!zooming || selStart === null) return
            if (animationFrameId) cancelAnimationFrame(animationFrameId)
            const end = svgX(e)   // use the release position itself, not the last animation frame
            const y1 = Math.round(scaleX.invert(Math.min(selStart, end)))
            const y2 = Math.round(scaleX.invert(Math.max(selStart, end)))
            if (y1 !== y2) {
                setYearSelection([y1, y2])
                setZoomed(true)
            }
            d3.select("#zoomUI").remove()
            zooming = false
            selStart = null
        }

        const handleMouseMove = (e) => {
            if (!zooming || selStart === null) return
            if (animationFrameId) cancelAnimationFrame(animationFrameId)
            animationFrameId = requestAnimationFrame(() => updateSelectionRect(svgX(e)))
        }

        // zoom
        graphSvg
            .on("mousedown", function (e) {
                selStart = svgX(e)
                zooming = true
                d3.select("#zoomUI").remove()
                d3.select(this).append("rect")
                    .attr("id", "zoomUI")
                    .style("pointer-events", "none")
                    .attr("height", height)
                    .attr("width", 1)
                    .attr("x", selStart)
            })
            .on("mouseup", finishSelection)
            .on("mousemove.zoom", handleMouseMove)
            .on("mousemove.ruler", (e) => {
                if (zooming) { hideRuler(); return }
                if (rulerFrameId) cancelAnimationFrame(rulerFrameId)
                rulerFrameId = requestAnimationFrame(() => {
                    updateRuler(svgX(e), scaleX, extent, height)
                })
            })
            .on("mouseleave.ruler", hideRuler)
            .on("dblclick", resetZoom)

        // releasing outside the svg still completes (or cancels) the selection
        d3.select(window).on("mouseup.zoomsel", finishSelection)

        drawAnnotations(scaleX, height)
        if (type === 'graph') drawGraph(rollup, scaleX, scaleY, panels, width, height)
        else d3.select('#graph').selectAll('g.graph-panels').remove()
        if (type === 'plot') drawTimePlot(rollup, scaleX, scaleY)

        const ruler = d3.select("#graph").selectAll(".hover-ruler").data([null])
        const rulerEnter = ruler.join("g")
            .attr("class", "hover-ruler")
            .style("display", "none")
            .style("pointer-events", "none")

        rulerEnter.selectAll(".ruler-line").data([null]).join("line")
            .attr("class", "ruler-line")
            .attr("y1", 0)
            .attr("y2", height)
            .attr("stroke", "#a0a0b6")
            .attr("stroke-width", 1)
            .attr("stroke-dasharray", "3,3")

        rulerEnter.selectAll(".ruler-label").data([null]).join("text")
            .attr("class", "ruler-label")
            .attr("y", -8)
            .attr("text-anchor", "middle")
            .attr("font-size", "11px")
            .attr("fill", "#565867")

        d3.select("#graph").select(".hover-ruler").raise()
        d3.select("#graph").select("#graph-plot").raise()   // time plot dots sit above the ruler
        d3.select("#graph").selectAll(".annotation-icon").raise()
        d3.select("#graph").selectAll(".plot-value-labels").raise()   // hovered dot's value sits above the annotation icons
        annotationYearRef.current = null   // redraw resets icon state
    }
    // hover filter
    function filterHover(id,mode,type) {
        if (mode === 'enter') {
            if (type === 'age' || type === 'gender') {
                const on = d3.select('#geometry-' + id).classed('vizActive')
                d3.select('#geometry-' + id).classed('vizHoverInactive', on).classed('vizHoverActive', !on)
                d3.select('#btn-' + id).classed('bandHover', true)
                // pie: draw the hovered slice on top so its whole outline shows
                if (type === 'gender') { const arc = document.getElementById('geometry-' + id); if (arc) d3.select(arc.parentNode).raise() }
            } else {
                if (d3.select('#geometry-' + id).classed('vizActive')) {
                    d3.select('#geometry-' + id).classed('vizHoverInactive',true)
                    d3.select('#geometry-' + id).classed('vizHoverActive',false)
                } else {
                    d3.select('#geometry-' + id).classed('vizHoverInactive',false)
                    d3.select('#geometry-' + id).classed('vizHoverActive',true)   
                } 
            }
        } else {
            if (type === 'age' || type === 'gender') {
                d3.select('#geometry-' + id).classed('vizHoverInactive',false).classed('vizHoverActive',false)
                d3.select('#btn-' + id).classed('bandHover', false)
                // pie: put the selected slices back on top so their outline isn't covered again
                if (type === 'gender') d3.select('#gender-svg').selectAll('.arc').filter(d => graphFilter.gender.includes(d.data.id)).raise()
            } else {
                d3.select('#geometry-' + id).classed('vizHoverInactive',false)
                d3.select('#geometry-' + id).classed('vizHoverActive',false)    
            }
        }
    }
    // select filter
    function filterSelect(id,type) {
        let all = []
        let filtered = []
        let curr = graphFilter[type]
        // age / sex: nothing is selected while the filter is off ([-1]); clicking selects a band,
        // clicking it again deselects it, and deselecting the last one turns the filter off
        if (type === 'age' || type === 'gender') {
            if (curr.includes(-1)) filtered = [id]
            else if (curr.includes(id)) filtered = curr.filter(d => d !== id)
            else filtered = [...curr, id]
            if (filtered.length === 0) filtered = [-1]
            setGraphFilter(prev => ({...prev, [type]: filtered}))
            return
        }
        if (type === 'age') all = filterData.age.map(d => d.id)
        if (type === 'source') all = filterData.source.map(obj => obj.codes).flat().filter(s => s.sum > 0).map(s => s.id)
        if (type === 'gender') all = filterData.gender.map(d => d.id)
        if (curr.includes(-1)) filtered = all.filter(d => d !== id)  
        else {
            if (!curr.includes(id)) {
                filtered = [...curr,id]
                if (filtered.length === all.length) filtered = [-1]
            } else filtered = curr.filter(d => d !== id)
        }
        if (filtered.length === 0) return 
        else {
            if (type === 'age') setGraphFilter(prev => ({...prev,age: filtered}))
            if (type === 'source') setGraphFilter(prev => ({...prev,source: filtered}))
            if (type === 'gender') setGraphFilter(prev => ({...prev,gender: filtered}))    
        }
    }
    // age filter brushing: dragging adds the range (or removes it, when the drag starts on a selected band)
    const ageSelected = () => graphFilter.age.includes(-1) ? [] : graphFilter.age
    function brushedAges(ids) {
        const current = ageSelected()
        const ages = brushMode === 'add'
            ? [...new Set([...current, ...ids])]
            : current.filter(a => !ids.includes(a))
        return ages.length === 0 ? [-1] : ages
    }
    // age band under an x position (clamped to the first / last band)
    function ageAt(x) {
        const ids = filterData.age.map(d => d.id)
        for (const id of ids) {
            const el = document.getElementById('btn-' + id)
            if (!el) continue
            const r = el.getBoundingClientRect()
            if (x <= r.right) return id
        }
        return ids[ids.length - 1]
    }
    function ageRange(a, b) {
        const ids = filterData.age.map(d => d.id)
        const i = ids.indexOf(ageAt(a)), j = ids.indexOf(ageAt(b))
        return ids.slice(Math.min(i, j), Math.max(i, j) + 1)
    }
    function paintAge(id, on) {
        d3.select('#btn-' + id).classed('bandOn', on).classed('bandHover', false)
        d3.select('#geometry-' + id)
            .classed('vizHoverInactive', false).classed('vizHoverActive', false)
            .classed('vizActive', on).classed('vizInactive', !on)
    }

    function ageBrush(e, mode) {
        if (mode === 'down') {
            brushing = true
            x1 = e.clientX
            x2 = undefined
            brushMode = ageSelected().includes(ageAt(x1)) ? 'remove' : 'add'
            return
        }

        if (mode === 'up') {
            // a drag within one band is a plain click (handled by the band's click handler)
            if (brushing && x2 !== undefined && ageAt(x1) !== ageAt(x2)) {
                const result = brushedAges(ageRange(x1, x2))
                const changed = result.length !== graphFilter.age.length || result.some(a => !graphFilter.age.includes(a))
                if (changed) setGraphFilter(prev => ({ ...prev, age: result }))
            }
            brushing = false
            return
        }

        if (!brushing) return
        x2 = e.clientX
        if (ageAt(x1) === ageAt(x2)) return
        // preview: every band shows what the drag would leave selected
        const result = brushedAges(ageRange(x1, x2))
        filterData.age.forEach(d => paintAge(d.id, result.includes(d.id)))
    }
    // filter tooltip
    function filterTooltip(d,mode,event) {
        if (mode === 'enter') {
            d3.select('#filter-name').html(d.code)
            d3.select('#filter-value').html(abbreviateNumber(d.sum))
            d3.select('#filter-tooltip')
                .style('left', function() {
                    const gap = 5
                    const w = document.getElementById('filter-tooltip').clientWidth
                    if (event.x + w > window.innerWidth) return (event.x - w - gap + 'px')
                    else return (event.x + gap + 'px')    
                })
                .style('top', function() {
                    const gap = 5
                    const h = document.getElementById('filter-tooltip').clientHeight
                    if (event.y + h > window.innerHeight) return (event.y - h - gap + 'px')  
                    else return (event.y + gap + 'px')
                })
                .transition().style('opacity',1)
        } else d3.select('#filter-tooltip').transition().style('opacity',0)
    }
    function abbreviateNumber(num) {
        const abs = Math.abs(num)
        if (abs >= 1e9) {
            return (num / 1e9).toFixed(1).replace(/\.0$/, '') + 'B'
        }
        if (abs >= 1e6) {
            return (num / 1e6).toFixed(1).replace(/\.0$/, '') + 'M'
        }
        if (abs >= 1e3) {
            return (num / 1e3).toFixed(1).replace(/\.0$/, '') + 'K'
        }
        return String(num)
    }
    function addAllSourceCategory(all,d) {
        let sources = graphFilter.source
        const categoryIds = d.codes.map(c => c.id)
        if (graphFilter.source.includes(-1)) {
            sources = all.filter(source => !categoryIds.includes(source))
            if (sources.length === 0) sources = graphFilter.source
        }
        else if (categoryIds.every(id => graphFilter.source.includes(id))) {
            sources = sources.filter(source => !categoryIds.includes(source))
            if (sources.length === 0) sources = graphFilter.source
        }
        else sources = [...graphFilter.source,...categoryIds].filter((e,n,l) => l.indexOf(e) === n)
        setGraphFilter(prev => ({...prev,source: sources}))
    }

    useEffect(() => {
        function handleClickOutside(e) {
            [['sources', 'source-collapsed'], ['gender', 'gender-collapsed'], ['age', 'age-collapsed']].forEach(([key, containerId]) => {
                if (!document.getElementById('dropdown-' + key)) return
                const container = document.getElementById(containerId)
                if (container && !container.contains(e.target)) {
                    d3.select('#open-' + key).style('display', 'block')
                    d3.select('#close-' + key).style('display', 'none')
                    d3.select('#dropdown-' + key).style('visibility', 'hidden')
                }
            })
        }
        document.addEventListener('click', handleClickOutside)
        return () => document.removeEventListener('click', handleClickOutside)
    }, [])

    function sizeLabelArea() {
        const group = document.getElementById('graph-group')
        const h = group.clientHeight
        const toggleH = document.getElementById('labels-handle')?.offsetHeight ?? 0
        const body = labelsOpen ? Math.max(h * 0.15 - margin, 0) : 0

        d3.select('#graph-labels')
            .style('max-height', body + 'px')
            .style('overflow-y', labelsOpen ? 'scroll' : 'hidden')
            .style('border-bottom-width', labelsOpen ? '1.5px' : '0px')
            // collapsed: no vertical padding either, so no part of the labels shows (just the handle)
            .style('padding-top', labelsOpen ? null : '0px')
            .style('padding-bottom', labelsOpen ? null : '0px')

        // ROOTLINE_EXTRA_GAP: extra space between the toolbar (#rootline-container) and the graph,
        // matches the margin-bottom added in index.css (24px vs the original 10px)
        const ROOTLINE_EXTRA_GAP = 14
        return h - body - toggleH - margin * 2 - ROOTLINE_EXTRA_GAP
    }

    function startLabelsDrag(e) {
        if (e.button !== 0) return
        e.preventDefault()
        e.currentTarget.setPointerCapture(e.pointerId)
        const labels = document.getElementById('graph-labels')
        const full = Math.max(document.getElementById('graph-group').clientHeight * 0.15 - margin, 0)
        const natural = Math.min(full, labels.scrollHeight)      // few labels: don't need the full height
        labelsDragRef.current = {
            startY: e.clientY,
            startH: labelsOpen ? labels.offsetHeight : 0,
            natural, moved: false, h: labelsOpen ? labels.offsetHeight : 0
        }
        d3.select(labels).style('transition', 'none').style('overflow-y', 'hidden')
    }

    function moveLabelsDrag(e) {
        const d = labelsDragRef.current
        if (!d) return
        const dy = e.clientY - d.startY
        if (Math.abs(dy) > 3) d.moved = true
        d.h = Math.min(d.natural, Math.max(0, d.startH + dy))
        // padding shrinks with the area, so dragging all the way up leaves nothing showing
        const pad = Math.min(16, d.h / 3) + 'px'
        d3.select('#graph-labels').style('max-height', d.h + 'px').style('padding-top', pad).style('padding-bottom', pad)
    }

    function endLabelsDrag(e) {
        const d = labelsDragRef.current
        if (!d) return
        labelsDragRef.current = null
        e.currentTarget.releasePointerCapture?.(e.pointerId)
        d3.select('#graph-labels').style('transition', null)

        let open
        if (!d.moved) open = !labelsOpen                  
        else if (labelsOpen) open = d.h > d.natural * 0.7       
        else open = d.h > d.natural * 0.3                  

        if (open === labelsOpen) sizeLabelArea()                 
        else setLabelsOpen(open)                                
    }

    const countGroup = t => t === 'person' || t === 'prevalence' ? 'person' : t === 'record' || t === 'measurement' ? 'record' : t 

    const isCompact = () => {
        const w = document.getElementById('graph-section')?.clientWidth ?? 0
        return w < window.innerWidth * 0.4 || graphSectionWidth === '40vw'
    }

    function sizeDropdownHeaders() {
        const bar = document.getElementById('graph-filters')
        if (!bar || !isCompact()) return

        const total = bar.clientWidth
        const SOURCE_MIN = 110      
        const SPACING = 40          

        const genderMax = Math.max(total * 0.3, 80)
        const ageMax = Math.max(total - genderMax - SOURCE_MIN - SPACING, 80)

        ;[['gender', genderMax], ['age', ageMax]].forEach(([key, max]) => {
            const hd = document.getElementById('header-' + key)
            const dd = document.getElementById('dropdown-' + key)
            if (!hd) return
            hd.style.maxWidth = max + 'px'
            hd.style.overflow = 'hidden'
            const wanted = dd ? Math.max(dd.clientWidth - 12, 0) : 0
            hd.style.minWidth = Math.min(wanted, max) + 'px'
        })
    }

    function applyFilterLayout() {
        if (!document.getElementById('graph-filters')) return
        const compact = isCompact()
        const collapsed = compact || !openFilters

        d3.select('#graph-filters').style('display', 'flex')
        d3.selectAll('#gender-viz, #age-viz, #source-viz').style('display', collapsed ? 'none' : 'flex')

        d3.selectAll('#gender-filter, #age-filter').style('display', compact ? 'none' : null)
        d3.selectAll('#gender-collapsed, #age-collapsed')
            .style('visibility', compact ? 'visible' : 'hidden')
            .style('height', compact ? 'auto' : 0)

        d3.select('#source-collapsed')
            .style('visibility', collapsed ? 'visible' : 'hidden')
            .style('height', collapsed ? 'auto' : 0)

        d3.select('#open-btn').style('display', !compact && !openFilters ? 'flex' : 'none')
        d3.select('#close-btn').style('display', !compact && openFilters ? 'flex' : 'none')

        sizeDropdownHeaders()
    }

    function toggleDropdown(key) {
        const open = d3.select('#open-' + key).style('display') === 'block'
        d3.select('#open-' + key).style('display', open ? 'none' : 'block')
        d3.select('#close-' + key).style('display', open ? 'block' : 'none')
        d3.select('#dropdown-' + key).style('visibility', open ? 'visible' : 'hidden')
    }

    useEffect(() => {
        applyFilterLayout()
        window.addEventListener('resize', applyFilterLayout)
        return () => window.removeEventListener('resize', applyFilterLayout)
    }, [openFilters, graphSectionWidth, filterData])

    // FILTER TITLES: the filter's name while it's off; what's selected (plus a clear button) while it's on
    function filterTitle(label, summary, onClear) {
        const active = !!summary
        return (
            <div className = {`btn flex filter-title ${active ? 'filterActive' : ''}`} title = {active ? 'Clear filter' : undefined} onClick = {onClear}>
                <p className = 'filterLabel'>{active ? summary : label}</p>
                {active && <span className = "filter-clear"><FontAwesomeIcon icon={faX} /></span>}
            </div>
        )
    }
    // "Female" / "Male, Female"
    function genderSummary() {
        if (graphFilter.gender.includes(-1)) return null
        const names = { 8507: 'Male', 8532: 'Female' }
        return [...graphFilter.gender].sort().map(id => names[id] ?? id).join(', ')
    }
    // neighbouring bands merge into one range: "Age 20–99", "Age 0–19, 60–69"
    function ageSummary() {
        if (graphFilter.age.includes(-1)) return null
        const ids = [...graphFilter.age].sort((a, b) => a - b)
        const groups = []
        ids.forEach(id => {
            const last = groups[groups.length - 1]
            if (last && id === last[1] + 1) last[1] = id
            else groups.push([id, id])
        })
        const text = groups.map(([a, b]) => `${a * 10}–${b * 10 + 9}`)
        return 'Age ' + (text.length > 2 ? `${text.slice(0, 2).join(', ')} +${text.length - 2}` : text.join(', '))
    }
    // included visit types: "PRIM_OUT, RE" or "PRIM_OUT +2"
    function sourceSummary() {
        if (graphFilter.source.includes(-1) || !filterData.source) return null
        const codes = filterData.source.flatMap(d => d.codes)
        const names = graphFilter.source.map(id => codes.find(c => c.id === id)?.code ?? id)
        return names.length > 2 ? `${names[0]} +${names.length - 1}` : names.join(', ')
    }

    // DRAW FILTERS
    useEffect(() => {
        if (filterData.gender && filterData.source && filterData.age) {
            if (filterData.gender.length > 0 && filterData.age.length > 0 && filterData.source.length > 0) {
                const group = countGroup(filterData.countType)
                const reset = group !== drawnGroup.current
                drawnGroup.current = group  
                if (reset) {
                    d3.selectAll('#age-viz .age-rect').interrupt().style('height', '0px')
                    d3.selectAll('#source-viz .source-geometry').interrupt().style('width', '0px')
                }
                // gender
                const genders = [8507,8532]
                const width = 40
                const height = 40
                const piMargin = 6
                const radius = Math.min(width, height) 
                d3.select("#gender-svg")
                    .attr("width", width)
                    .attr("height", height)
                    .append('g')
                    .attr("transform", `translate(${width/2}, ${height/2 - piMargin}) rotate(180)`) 
                const pieData = d3.pie().value(d => d.sum).sort(null)(filterData.gender)
                const arcGenerator = d3.arc()
                    .innerRadius(0)
                    .outerRadius(radius)
                d3.select('#gender-labels').selectAll('.gender').data(filterData.gender, d => d.id)
                    .join(enter => {
                        enter.append('div')
                            .classed('gender btn flex band',true)
                            .classed('bandOn', d => graphFilter.gender.includes(d.id))
                            .attr('id',d => 'btn-'+d.id)
                            .html(d => d.id === 8507 ? 'Male' : 'Female')
                            .on('mouseover',(e,d) => filterHover(d.id,'enter','gender'))
                            .on('mouseout',(e,d) => filterHover(d.id,'leave','gender'))
                            .on('click',(e,d) => filterSelect(d.id,'gender'))
                    },update => {
                        update  
                            .classed('bandOn', d => graphFilter.gender.includes(d.id))
                            .on('mouseover',(e,d) => filterHover(d.id,'enter','gender'))
                            .on('mouseout',(e,d) => filterHover(d.id,'leave','gender'))
                            .on('click',(e,d) => filterSelect(d.id,'gender'))
                    })
                d3.select("#gender-svg").selectAll(".arc").data(pieData, d => d.data.id)
                    .join(enter => {
                        const container = enter.append('g')
                            .classed('arc',true)  
                        container.append('path')
                            .classed('arc-path btn viz',true)
                            .classed('vizInactive', d => !graphFilter.gender.includes(d.data.id))
                            .classed('vizActive', d => graphFilter.gender.includes(d.data.id))
                            .attr('id', d => 'geometry-'+d.data.id)
                            .attr("d", d => d.endAngle === d.startAngle ? null : arcGenerator(d))
                            .on("mouseover", (e,d) => filterHover(d.data.id, "enter",'gender'))
                            .on("mouseout", (e,d) => filterHover(d.data.id, "leave",'gender'))
                            .on("click", (e,d) => filterSelect(d.data.id, "gender"))
                            .attr("transform", `translate(${width/2}, ${height/2}) scale(0.5) rotate(180)`)
                            // .style('fill', d => graphFilter.gender.includes(-1) && d.data.id === maxGender ? '#c9c9d5' : 'color-mix(in srgb, #c9c9d5, white 20%)')
                        container.append('text')
                            .classed('arc-text vizLabel num',true)
                            // .classed('labelActive', (d) => graphFilter.gender.includes(d.data.id) || graphFilter.gender.includes(-1) ? true : false)
                            .attr('id', d => 'viz-label-'+d.data.id)
                            .text(d => d.data.sum === 0 ? '' : abbreviateNumber(d.data.sum))
                            .attr("x", d => d.data.id === genders[0] ? -radius/2 : radius/2) 
                            .attr("y", radius/2 + piMargin) 
                            .attr("text-anchor", d => d.data.id === genders[0] ? "end" : "start") 
                            .style('font-weight', d => graphFilter.gender.includes(d.data.id) ? 500 : 400)
                            .style('fill', d => graphFilter.gender.includes(-1) ? (d.data.id === maxGender ? 'color-mix(in srgb, #1d1d23 85%, #f4f4f5)' : 'color-mix(in srgb, #1d1d23 40%, #f4f4f5)') : graphFilter.gender.includes(d.data.id) ? '#1d1d23' : 'color-mix(in srgb, #1d1d23 40%, #f4f4f5)')
                            .attr("transform", `translate(${width/2}, ${height/2 - piMargin})`)
                    },update=>{
                        update.select('.arc-path')
                            .classed('vizInactive', d => !graphFilter.gender.includes(d.data.id))
                            .classed('vizActive', d => graphFilter.gender.includes(d.data.id))
                            .on("mouseover", (e,d) => filterHover(d.data.id, "enter",'gender'))
                            .on("mouseout", (e,d) => filterHover(d.data.id, "leave",'gender'))
                            .on("click", (e,d) => filterSelect(d.data.id, "gender"))
                            .transition()
                            .attr("d", d => d.endAngle === d.startAngle ? null : arcGenerator(d))
                            // .style('fill', d => graphFilter.gender.includes(-1) && d.data.id === maxGender ? '#c9c9d5' : 'color-mix(in srgb, #c9c9d5, white 20%)')
                        update.select('.arc-text')
                            // .classed('labelActive', (d) => graphFilter.gender.includes(d.data.id) || graphFilter.gender.includes(-1) ? true : false)
                            .text(d => d.data.sum === 0 ? '' : abbreviateNumber(d.data.sum))
                            .attr("x", d => d.data.id === genders[0] ? -radius/2 : radius/2) 
                            .attr("y", radius/2 + piMargin) 
                            .attr("text-anchor", d => d.data.id === genders[0] ? "end" : "start") 
                            .style('font-weight', d => graphFilter.gender.includes(d.data.id) ? 500 : 400)
                            .style('fill', d => graphFilter.gender.includes(-1) ? (d.data.id === maxGender ? 'color-mix(in srgb, #1d1d23 85%, #f4f4f5)' : 'color-mix(in srgb, #1d1d23 40%, #f4f4f5)') : graphFilter.gender.includes(d.data.id) ? '#1d1d23' : 'color-mix(in srgb, #1d1d23 40%, #f4f4f5)')
                    })
                // selected slices on top, so their outline isn't covered by the neighbouring slice's white separator
                d3.select('#gender-svg').selectAll('.arc').filter(d => graphFilter.gender.includes(d.data.id)).raise()
                // age
                // count labels (age bars, sex pie): no filter -> highest / lowest age and the larger sex almost full, the rest faded;
                // filter on -> selected values full (medium weight), everything else faded equally
                const ageExtent = d3.extent(filterData.age.map(d => d.sum))
                const scaleHeight = d3.scaleLinear().domain([0,ageExtent[1]]).range([0,30])
                d3.select('#age-labels').selectAll('.age').data(filterData.age, d => d.id)
                    .join(enter => {
                        enter.append('div')
                            .classed('age btn flex band num',true)
                            .classed('bandOn', d => graphFilter.age.includes(d.id))
                            .attr('id',d => 'btn-'+d.id)
                            .html(d => d.id*10+'-'+(d.id*10+9))
                            .on('mouseover',(e,d) => filterHover(d.id,'enter','age'))
                            .on('mouseout',(e,d) => filterHover(d.id,'leave','age'))
                            .on('click',(e,d) => filterSelect(d.id,'age'))
                    },update => {
                        update  
                            .classed('bandOn', d => graphFilter.age.includes(d.id))
                            .classed('bandHover', false)
                            .on('mouseover',(e,d) => filterHover(d.id,'enter','age'))
                            .on('mouseout',(e,d) => filterHover(d.id,'leave','age'))
                            .on('click',(e,d) => filterSelect(d.id,'age'))
                    },exit => exit.remove())
                d3.select('#age-viz').selectAll('.age-geometry').data(filterData.age, d => d.id)
                    .join(enter => {
                        const container = enter.append('div')
                            .classed('age-geometry',true)
                            .style('display','flex')
                            .style('flex-direction','column')
                        container.append('p')
                            .classed('age-p vizLabel num',true)
                            // .classed('labelActive', d => graphFilter.age.includes(d.id) || graphFilter.age.includes(-1) ? true : false)
                            .attr('id',d=>'viz-label-'+d.id)
                            .style('font-weight', d => graphFilter.age.includes(d.id) ? 500 : 400)
                            .style('color', d => graphFilter.age.includes(-1) ? (ageExtent.includes(d.sum) ? 'color-mix(in srgb, #1d1d23 85%, #f4f4f5)' : 'color-mix(in srgb, #1d1d23 40%, #f4f4f5)') : graphFilter.age.includes(d.id) ? '#1d1d23' : 'color-mix(in srgb, #1d1d23 40%, #f4f4f5)')
                            .html(d => d.sum === 0 ? '' : abbreviateNumber(d.sum))
                        container.append('div')
                            .classed('age-rect btn viz',true)
                            .classed('vizInactive', d => !graphFilter.age.includes(d.id))
                            .classed('vizActive', d => graphFilter.age.includes(d.id))
                            .attr('id', d => 'geometry-'+d.id)
                            .on('mouseover', (e,d) => filterHover(d.id, 'enter','age'))
                            .on('mouseout', (e,d) => filterHover(d.id, 'leave','age'))
                            .on('click', (e,d) => filterSelect(d.id, 'age'))
                            .transition() 
                            .style('height', d => d.sum === 0 ? '0px' : scaleHeight(d.sum) + 'px')
                    },update => {
                        update.select('.age-p')
                            // .classed('labelActive', d => graphFilter.age.includes(d.id) || graphFilter.age.includes(-1) ? true : false)
                            .style('font-weight', d => graphFilter.age.includes(d.id) ? 500 : 400)
                            .style('color', d => graphFilter.age.includes(-1) ? (ageExtent.includes(d.sum) ? 'color-mix(in srgb, #1d1d23 85%, #f4f4f5)' : 'color-mix(in srgb, #1d1d23 40%, #f4f4f5)') : graphFilter.age.includes(d.id) ? '#1d1d23' : 'color-mix(in srgb, #1d1d23 40%, #f4f4f5)')
                            .html(d => d.sum === 0 ? '' : abbreviateNumber(d.sum))
                        update.select('.age-rect')
                            .classed('vizInactive', d => !graphFilter.age.includes(d.id))
                            .classed('vizActive', d => graphFilter.age.includes(d.id))
                            .on('mouseover', (e,d) => filterHover(d.id, 'enter','age'))
                            .on('mouseout', (e,d) => filterHover(d.id, 'leave','age'))
                            .on('click', (e,d) => filterSelect(d.id, 'age'))
                            .transition()    
                            .style('height', d => d.sum === 0 ? '0px' : scaleHeight(d.sum) + 'px')
                    })   
                // source viz
                const allSources = filterData.source.map(d => d.codes).flat()
                const subtract = filterData.age.length < 11 ? 40 : 60
                const add = filterData.age.length < 11 ? 40 : 30
                const sourceWidth = document.getElementById("graph-filters").clientWidth - document.getElementById('gender-container').clientWidth - document.getElementById('age-container').clientWidth - (5*allSources.length) - subtract
                const maxWidth = sourceWidth + add
                document.getElementById("header-sources").style.maxWidth =  maxWidth + 'px'
                // const filteredSources = filterData.source.map(obj => ({...obj,codes:obj.codes.filter(c => c.sum !== 0)})).filter(obj => obj.codes.length > 0)
                // const allFiltered = filteredSources.map(d => d.codes).flat().map(d => d.id)
                // const categorySums = filteredSources.map(obj => d3.sum(obj.codes.map(c => c.sum)))
                // const scaleWidth = d3.scaleLinear().domain([0,d3.extent(categorySums)[1]]).range([5,sourceWidth])
                const filteredSources = filterData.source
                    .map(obj => {
                        const codes = obj.codes.filter(c => c.sum !== 0)
                        return { ...obj, codes, total: d3.sum(codes, c => c.sum) }
                    })
                    .filter(obj => obj.codes.length > 0)
                    .sort((a, b) => d3.descending(a.total, b.total))   

                const allFiltered = filteredSources.map(d => d.codes).flat().map(d => d.id)
                const categorySums = filteredSources.map(obj => obj.total)
                const maxCategorySum = d3.max(categorySums)
                const minCategorySum = d3.min(categorySums)
                const scaleWidth = d3.scaleLinear().domain([0, maxCategorySum]).range([5, 100])
                d3.select('#dropdown-sources').selectAll('.source-section').data(filteredSources, d => d.key)
                    .join(enter => {
                        const category = enter.append('div')
                            .classed('source-section',true)
                            .style('width','100%')
                        const title = category.append('div')
                            .classed('flex',true)
                        title.append('p')
                            .classed('category-dropdown-p',true)
                            .style('padding-right','5px')
                            .html(d => d.key == 'Long.' ? 'Longitudinal' : d.key === 'Reg.' ? 'Registry' : d.key)
                            .style('font-weight', d => d.codes.map(c => c.id).every(id => graphFilter.source.includes(id)) || graphFilter.source.includes(-1) ? 500 : 400)
                        const checkBox = title.append('div')
                            .classed('category-check-box checkMarkBox marginRight btn',true)
                            .style('width','10px')
                            .style('height','10px')
                            .style('border', d => d.codes.map(c => c.id).every(id => graphFilter.source.includes(id)) || graphFilter.source.includes(-1) ? '1px solid #9597a6' : '1px solid #c4c4cc')
                            .on('click',(e,d) => {addAllSourceCategory(allFiltered,d)})
                        checkBox.append('i')
                            .classed('category-check-mark fa-solid fa-check',true)
                            .style('font-size','8px')
                            .style('display', d => d.codes.map(c => c.id).every(id => graphFilter.source.includes(id)) || graphFilter.source.includes(-1) ? 'block' : 'none')
                        category.selectAll(".source").data(d => d.codes, d => d.key)
                            .join(enter => {
                                const container = enter.append('div')
                                    .classed('source flex',true)  
                                    .style('opacity', d => d.sum > 0 ? 1 : 0.2) 
                                    .style('pointer-events', d => d.sum > 0 ? 'all' : 'none')
                                container.append('div') 
                                    .classed('source-check-box checkBox',true)
                                    .attr('id', d => 'check-box-'+d.id)
                                    .style('background-color', d => graphFilter.source.includes(d.id) || (graphFilter.source.includes(-1) && d.sum > 0) ? '#1d1d23' : 'transparent')
                                    .style('border', d => graphFilter.source.includes(d.id) || (graphFilter.source.includes(-1) && d.sum > 0)? '1px solid #1d1d23' : '1px solid #cccccc')
                                    .on('click', (e,d) => {
                                        e.stopPropagation()
                                        filterSelect(d.id,'source')
                                    })
                                container.append('p')
                                    .classed('source-p btn',true)
                                    .attr('id', d => 'source-'+d.id)
                                    .style('font-weight', d => graphFilter.source.includes(d.id) || (graphFilter.source.includes(-1) && d.sum > 0)? 500 : 400)
                                    .style('color', d => graphFilter.source.includes(d.id) || (graphFilter.source.includes(-1) && d.sum > 0)? '#1d1d23' : '#565867')
                                    .html(d => d.code)    
                            },update => {
                                update 
                                    .style('opacity', d => d.sum > 0 ? 1 : 0.2) 
                                    .style('pointer-events', d => d.sum > 0 ? 'all' : 'none')
                                update.select('.source-check-box')
                                    .style('background-color', d => graphFilter.source.includes(d.id) || (graphFilter.source.includes(-1) && d.sum > 0) ? '#1d1d23' : 'transparent')
                                    .style('border', d => graphFilter.source.includes(d.id) || (graphFilter.source.includes(-1) && d.sum > 0)? '1px solid #1d1d23' : '1px solid #cccccc')
                                    .on('click', (e,d) => {
                                        e.stopPropagation()
                                        filterSelect(d.id,'source')
                                    })
                                update.select('.source-p')
                                    .style('font-weight', d => graphFilter.source.includes(d.id) || (graphFilter.source.includes(-1) && d.sum > 0)? 500 : 400)
                                    .style('color', d => graphFilter.source.includes(d.id) || (graphFilter.source.includes(-1) && d.sum > 0)? '#1d1d23' : '#565867')
                                    .html(d => d.code)
                            })      
                    },update => {
                        update.selectAll('.category-dropdown-p')
                            .style('font-weight', d => d.codes.map(c => c.id).every(id => graphFilter.source.includes(id)) || graphFilter.source.includes(-1) ? 500 : 400)
                        update.selectAll('.category-check-box')
                            .style('border', d => d.codes.map(c => c.id).every(id => graphFilter.source.includes(id)) || graphFilter.source.includes(-1) ? '1px solid #9597a6' : '1px solid #c4c4cc')
                            .on('click',(e,d) => {addAllSourceCategory(allFiltered,d)})
                        update.selectAll('.category-check-mark')
                            .style('display', d => d.codes.map(c => c.id).every(id => graphFilter.source.includes(id)) || graphFilter.source.includes(-1) ? 'block' : 'none')
                        update.selectAll(".source").data(d => d.codes, d => d.key)
                            .join(enter => {
                                const container = enter.append('div')
                                    .classed('source flex',true)  
                                    .style('opacity', d => d.sum > 0 ? 1 : 0.2) 
                                    .style('pointer-events', d => d.sum > 0 ? 'all' : 'none')
                                container.append('div') 
                                    .classed('source-check-box checkBox',true)
                                    .attr('id', d => 'check-box-'+d.id)
                                    .style('background-color', d => graphFilter.source.includes(d.id) || (graphFilter.source.includes(-1) && d.sum > 0) ? '#1d1d23' : 'transparent')
                                    .style('border', d => graphFilter.source.includes(d.id) || (graphFilter.source.includes(-1) && d.sum > 0)? '1px solid #1d1d23' : '1px solid #cccccc')
                                    .on('click', (e,d) => {
                                        e.stopPropagation()
                                        filterSelect(d.id,'source')
                                    })
                                container.append('p')
                                    .classed('source-p btn',true)
                                    .attr('id', d => 'source-'+d.id)
                                    .style('font-weight', d => graphFilter.source.includes(d.id) || (graphFilter.source.includes(-1) && d.sum > 0)? 500 : 400)
                                    .style('color', d => graphFilter.source.includes(d.id) || (graphFilter.source.includes(-1) && d.sum > 0)? '#1d1d23' : '#565867')
                                    .html(d => d.code)    
                            },update => {
                                update 
                                    .style('opacity', d => d.sum > 0 ? 1 : 0.2) 
                                    .style('pointer-events', d => d.sum > 0 ? 'all' : 'none')
                                update.select('.source-check-box')
                                    .style('background-color', d => graphFilter.source.includes(d.id) || (graphFilter.source.includes(-1) && d.sum > 0) ? '#1d1d23' : 'transparent')
                                    .style('border', d => graphFilter.source.includes(d.id) || (graphFilter.source.includes(-1) && d.sum > 0)? '1px solid #1d1d23' : '1px solid #cccccc')
                                    .on('click', (e,d) => {
                                        e.stopPropagation()
                                        filterSelect(d.id,'source')
                                    })
                                update.select('.source-p')
                                    .style('font-weight', d => graphFilter.source.includes(d.id) || (graphFilter.source.includes(-1) && d.sum > 0)? 500 : 400)
                                    .style('color', d => graphFilter.source.includes(d.id) || (graphFilter.source.includes(-1) && d.sum > 0)? '#1d1d23' : '#565867')
                                    .html(d => d.code)
                            })      
                    })
                d3.select('#dropdown-sources').selectAll('.source-section')
                    .sort((a, b) => d3.descending(a.total, b.total))
                const sourceViz = d3.select('#source-viz')
                sourceViz.selectAll('.category').data(filteredSources, d => d.key)
                    .join(enter => {
                        const category = enter.append('div')
                            .classed('category',true)
                            .style('margin','1px 0px 1px 0px')
                            .style('widdth','100%')
                        const label = category.append('div')
                            .classed('category-flex flex btn',true)
                            .style("order",0)
                            .on('click',(e,d) => {addAllSourceCategory(allFiltered,d)})
                        label.append('p')
                            .classed('category-p',true)
                            .html(d => d.key)
                            .style('position','relative')
                            .style('padding-right','5px')
                            .style('margin',0)
                            .style('width','25px')
                            .style('font-weight', d => d.codes.map(c => c.id).every(id => graphFilter.source.includes(id)) || graphFilter.source.includes(-1) ? 500 : 400)
                            .on('mouseover', (e,d) => {
                                const el = e.currentTarget
                                el.__hoverTimeout__ = setTimeout(() => {
                                    if (d.key === 'Long.') showActionLabel('Longitudinal','enter',e)
                                    if (d.key === 'Reg.') showActionLabel('Registry','enter',e)
                                }, 1200) 
                            })
                            .on('mouseout', (e,d) => {
                                clearTimeout(e.currentTarget.__hoverTimeout__)
                                showActionLabel('','leave',e)
                            })
                        const checkBox = label.append('div')
                            .classed('source-check-box checkMarkBox marginRight btn',true)
                            .style('width','10px')
                            .style('height','10px')
                            .style('border', d => d.codes.map(c => c.id).every(id => graphFilter.source.includes(id)) || graphFilter.source.includes(-1) ? '1px solid #9597a6' : '1px solid #c4c4cc')
                        checkBox.append('i')
                            .classed('source-check-mark fa-solid fa-check',true)
                            .style('font-size','8px')
                            .style('display', d => d.codes.map(c => c.id).every(id => graphFilter.source.includes(id)) || graphFilter.source.includes(-1) ? 'block' : 'none')
                        category.selectAll(".source-geometry").data(d => d.codes, d => d.id)
                            .join(enter => {
                                enter.append('div')
                                    .classed('source-geometry viz flex btn',true)
                                    .classed('vizInactive', d => !graphFilter.source.includes(d.id) && !graphFilter.source.includes(-1) ? true : false)
                                    .classed('vizActive', d => graphFilter.source.includes(d.id) || graphFilter.source.includes(-1) ? true : false)
                                    .attr('id',d => 'geometry-'+d.id)
                                    .html(d => {
                                        const max = scaleWidth(d.sum) / 6
                                        return max < 2 ? '' : d.code.length > max ? d.code.substring(0,max) : d.code
                                    })
                                    .style('width',d => scaleWidth(d.sum) + '%') 
                                    .style('height','18px')
                                    .style('font-size','8px')
                                    .on('mouseover',(e,d) => {
                                        filterTooltip(d,'enter',e)
                                        filterHover(d.id,'enter','source')
                                    })
                                    .on('mouseout',(e,d) => {
                                        filterTooltip(d,'leave',e)
                                        filterHover(d.id,'leave','source')
                                    })
                                    .on('click',(e,d)=>filterSelect(d.id,'source'))
                            },update => {
                                update  
                                    .classed('vizInactive', d => !graphFilter.source.includes(d.id) && !graphFilter.source.includes(-1) ? true : false)
                                    .classed('vizActive', d => graphFilter.source.includes(d.id) || graphFilter.source.includes(-1) ? true : false)
                                    .html(d => {
                                        const max = scaleWidth(d.sum) / 6
                                        return max < 2 ? '' : d.code.length > max ? d.code.substring(0,max) : d.code
                                    })
                                    .on('mouseover',(e,d) => {
                                        filterTooltip(d,'enter',e)
                                        filterHover(d.id,'enter','source')
                                    })
                                    .on('mouseout',(e,d) => {
                                        filterTooltip(d,'leave',e)
                                        filterHover(d.id,'leave','source')
                                    })
                                    .on('click',(e,d)=>filterSelect(d.id,'source'))
                                    .transition()
                                    .style('width',d => scaleWidth(d.sum) + '%') 
                            })   
                    },update => {
                        update.selectAll('.category-flex')
                            .on('click',(e,d) => {addAllSourceCategory(allFiltered,d)})
                        update.selectAll('.category-p')
                            .style('font-weight', d => d.codes.map(c => c.id).every(id => graphFilter.source.includes(id)) || graphFilter.source.includes(-1) ? 500 : 400)
                            .on('mouseover', (e,d) => {
                                const el = e.currentTarget
                                el.__hoverTimeout__ = setTimeout(() => {
                                    if (d.key === 'Long.') showActionLabel('Longitudinal','enter',e)
                                    if (d.key === 'Reg.') showActionLabel('Registry','enter',e)
                                }, 1200) 
                            })
                            .on('mouseout', (e,d) => {
                                clearTimeout(e.currentTarget.__hoverTimeout__)
                                showActionLabel('','leave',e)
                            })
                        update.selectAll('.source-check-box')
                            .style('border', d => d.codes.map(c => c.id).every(id => graphFilter.source.includes(id)) || graphFilter.source.includes(-1) ? '1px solid #9597a6' : '1px solid #c4c4cc')
                        update.selectAll('.source-check-mark')
                            .style('display', d => d.codes.map(c => c.id).every(id => graphFilter.source.includes(id)) || graphFilter.source.includes(-1) ? 'block' : 'none')
                        update.selectAll(".source-geometry").data(d => d.codes, d => d.id)
                            .join(enter => {
                                enter.append('div')
                                    .classed('source-geometry viz flex btn',true)
                                    .classed('vizInactive', d => !graphFilter.source.includes(d.id) && !graphFilter.source.includes(-1) ? true : false)
                                    .classed('vizActive', d => graphFilter.source.includes(d.id) || graphFilter.source.includes(-1) ? true : false)
                                    .attr('id',d => 'geometry-'+d.id)
                                    .html(d => {
                                        const max = scaleWidth(d.sum) / 6
                                        return max < 2 ? '' : d.code.length > max ? d.code.substring(0,max) : d.code
                                    })
                                    .style('width',d => scaleWidth(d.sum) + '%') 
                                    .style('height','18px')
                                    .style('font-size','8px')
                                    .on('mouseover',(e,d) => {
                                        filterTooltip(d,'enter',e)
                                        filterHover(d.id,'enter','source')
                                    })
                                    .on('mouseout',(e,d) => {
                                        filterTooltip(d,'leave',e)
                                        filterHover(d.id,'leave','source')
                                    })
                                    .on('click',(e,d)=>filterSelect(d.id,'source'))
                            },update => {
                                update  
                                    .classed('vizInactive', d => !graphFilter.source.includes(d.id) && !graphFilter.source.includes(-1) ? true : false)
                                    .classed('vizActive', d => graphFilter.source.includes(d.id) || graphFilter.source.includes(-1) ? true : false)
                                    .html(d => {
                                        const max = scaleWidth(d.sum) / 6
                                        return max < 2 ? '' : d.code.length > max ? d.code.substring(0,max) : d.code
                                    })
                                    .on('mouseover',(e,d) => {
                                        filterTooltip(d,'enter',e)
                                        filterHover(d.id,'enter','source')
                                    })
                                    .on('mouseout',(e,d) => {
                                        filterTooltip(d,'leave',e)
                                        filterHover(d.id,'leave','source')
                                    })
                                    .on('click',(e,d)=>filterSelect(d.id,'source'))
                                    .transition()
                                    .style('width',d => scaleWidth(d.sum) + '%') 
                            }) 
                    })
                sourceViz.selectAll('.category')
                    .sort((a, b) => d3.descending(a.total, b.total))

                
                const axis = sourceViz.selectAll('.source-axis')
                    .data(maxCategorySum > 0 ? [maxCategorySum] : [])
                    .join(enter => {
                        const div = enter.append('div').classed('source-axis num', true)
                        div.append('p').classed('source-axis-label', true).style('margin', 0)
                        div.append('div').classed('source-axis-tick', true)
                        return div
                    })
                axis.lower()
                    .style('width', '100%')
                    .style('box-sizing', 'border-box')
                    .style('text-align', 'right')
                    .style('font-size', '8px')
                    .style('color', '#565867')
                axis.select('.source-axis-label')
                    .text(d => abbreviateNumber(d))
                axis.select('.source-axis-tick')
                    .style('height', '4px')
                    .style('border-right', '1px solid #c9c9d5')

                const sourceSelections = !graphFilter.source.includes(-1) && !allSources.filter(s => s.sum > 0).map(s => s.id).every(id => graphFilter.source.includes(id)) ? graphFilter.source.map(id => allSources.find(d => d.id === id).code) : ['All']
                d3.select('#header-sources').classed('dropdownHeader-flexPadding',!sourceSelections.includes('All') ? true : false)
                const selections = d3.select('#source-selections')
                    .selectAll('.source-selection')
                    .data(sourceSelections, d => d)
                const merged = selections.join(
                    enter => {
                        const div = enter.append('div')
                            .classed('source-selection flex',true)
                            .classed('dropdownTitleEl', () => !sourceSelections.includes('All') ? true : false)
                            .classed('filterActive', () => !sourceSelections.includes('All') ? true : false)
                            .style('pointer-events', () => !sourceSelections.includes('All') ? 'all' : 'none')
                        div.append('p')
                            .html(d => d)
                        div.append('i')
                            .classed('fa-solid fa-x icon',true)
                            .style('display', () => !sourceSelections.includes('All') ? 'block' : 'none')
                        return div
                    },
                    update => update,
                    exit => exit.remove()
                )
                merged
                    .on('click', (e, d) => {
                        const id = allSources.find(s => s.code === d).id
                        let sources = graphFilter.source.filter(s => s !== id)
                        if (sources.length === 0) sources = [-1]
                        setGraphFilter(prev => ({...prev,source: sources}))
                    })
                const minWidth = document.getElementById('dropdown-sources').clientWidth - 12
                document.getElementById("header-sources").style.minWidth = minWidth > maxWidth ? maxWidth + 'px' : minWidth  + 'px'
            } 
        }
    },[filterData,graphSectionWidth])

    // FILTER DROPDOWNS (gender / age)
    useEffect(() => {
        if (!filterData.gender || !filterData.age) return
        const configs = [
            { key: 'gender', data: filterData.gender, label: d => d.id === 8507 ? 'Male' : 'Female' },
            { key: 'age', data: filterData.age, label: d => d.id * 10 + '-' + (d.id * 10 + 9) }
        ]
        configs.forEach(({ key, data, label }) => {
            if (data.length === 0) return
            const items = data.map(d => ({ id: d.id, label: label(d) }))
            const current = graphFilter[key]
            const isOn = id => current.includes(id)
            const selected = items.filter(i => isOn(i.id))
            const allOn = current.includes(-1)   // filter off

            const rows = d3.select('#dropdown-' + key).selectAll('.source').data(items, d => d.id)
                .join(enter => {
                    const c = enter.append('div').classed('source flex', true)
                    c.append('div').classed('source-check-box checkBox', true)
                    c.append('p').classed('source-p btn', true)
                    return c
                })
            rows.select('.source-check-box')
                .style('background-color', d => isOn(d.id) ? '#1d1d23' : 'transparent')
                .style('border', d => isOn(d.id) ? '1px solid #1d1d23' : '1px solid #cccccc')
                .on('click', (e, d) => { e.stopPropagation(); filterSelect(d.id, key) })
            rows.select('.source-p')
                .style('font-weight', d => isOn(d.id) ? 500 : 400)
                .style('color', d => isOn(d.id) ? '#1d1d23' : '#565867')
                .html(d => d.label)
                .on('click', (e, d) => { e.stopPropagation(); filterSelect(d.id, key) })

            const chips = allOn ? [{ id: 'all', label: 'All' }] : selected
            const canRemove = !allOn
            d3.select('#' + key + '-selections').selectAll('.source-selection').data(chips, d => d.id)
                .join(enter => {
                    const div = enter.append('div').classed('source-selection flex', true)
                    div.append('p')
                    div.append('i').classed('fa-solid fa-x icon', true)
                    return div
                })
                .classed('dropdownTitleEl', !allOn)
                .classed('filterActive', !allOn)
                .style('flex-shrink', 0)
                .style('pointer-events', canRemove ? 'all' : 'none')
                .on('click', (e, d) => filterSelect(d.id, key))
                .each(function (d) {
                    d3.select(this).select('p').html(d.label)
                    d3.select(this).select('i').style('display', canRemove ? 'block' : 'none')
                })

            d3.select('#header-' + key).classed('dropdownHeader-flexPadding', !allOn)
            // const dd = document.getElementById('dropdown-' + key)
            // const hd = document.getElementById('header-' + key)
            // if (dd && hd) hd.style.minWidth = Math.max(dd.clientWidth - 12, 0) + 'px'
        })
        sizeDropdownHeaders()
    }, [filterData, graphFilter])

    // RECORD COUNTS
    useEffect(() => {
        if (graphContainerRef.current && upsetContainerRef.current && extent) {
            const fullHeight = document.getElementById('graph-section-container').clientHeight 
            const filterHeight = 150 + margin
            const containerWidth = document.getElementById('graph-section').clientWidth
            // if (containerWidth < window.innerWidth*0.4 || graphSectionWidth === '40vw') d3.select('#graph-filters').style('display','none')
            // else d3.select('#graph-filters').style('display','flex')
            if (countType === 'record') {
                const chartMargin = { top: 0, right: 0, bottom: 60, left: 50 }
                document.getElementById("graph-group").style.height = fullHeight - filterHeight - margin + 'px'
                const containerHeight = sizeLabelArea()
                document.getElementById("graph-container").style.height = document.getElementById("graph-group").clientHeight - filterHeight - margin + 'px'

                const outerWidth = containerWidth - margin * 2
                const outerHeight = containerHeight
                const innerWidth = outerWidth - chartMargin.left - chartMargin.right
                const innerHeight = outerHeight - chartMargin.top - chartMargin.bottom

                d3.select("#graph")
                    .attr("width", outerWidth)
                    .attr("height", outerHeight)
                    .attr("viewBox", `${-chartMargin.left} ${-chartMargin.top} ${outerWidth} ${outerHeight}`)

                d3.select("#clip rect")
                    .attr("width", innerWidth)
                    .attr("height", innerHeight)

                // graph ticks
                const ticks1 = ((extent[1]-extent[0])/(Math.round((extent[1]-extent[0])/10)))*Math.round((extent[1]-extent[0])/10)
                const ticks2 = innerWidth < 400 ? Math.round(innerWidth/60) : ticks1 < 10 || !ticks1 ? Math.round(extent[1]-extent[0]) : 10
                const ticks = { one: ticks1, two: ticks2 }

                getGraph(stackData, innerWidth, innerHeight, ticks, 'graph')
                drawAxisLabels(innerWidth, innerHeight, chartMargin, "Year", "Record counts")
            } 
        }
    }, [countType,extent,stackData,graphSectionWidth,openFilters,showRootLine,labelsOpen,stackOrder,splitPanels])

    // PERSON COUNTS
    useEffect(() => {
        if (countType === 'person') {
            if (personData && personData.length > 0) {
                const fullHeight = document.getElementById('graph-section-container').clientHeight 
                const filterHeight = document.getElementById('graph-filters').clientHeight + document.getElementById('year-filter').clientHeight + margin
                const containerWidth = document.getElementById('graph-section').clientWidth
                document.getElementById("upset-container").style.height = fullHeight - filterHeight - margin + 'px'
                document.getElementById("upset-container").style.width = containerWidth - (margin*2) + 'px'
                drawUpset()    
            } else {
                d3.select('#sets-layer').selectAll('*').remove()
                d3.select('#upsets-layer').selectAll('*').remove()
                d3.select('#types-layer').selectAll('*').remove()
                d3.select('#y-axis-layer').selectAll('*').remove()    
            }    
        }
    }, [personData,graphSectionWidth,openFilters,extent])

    // PREVALENCE / INCIDENCE 
    useEffect(() => {
        if (countType === 'prevalence' || countType === 'incidence') {
            const chartMargin = { top: 0, right: 0, bottom: 60, left: 50 }
            const fullHeight = document.getElementById('graph-section-container').clientHeight
            const filterHeight = 150 + margin
            const containerWidth = document.getElementById('graph-section').clientWidth
            // if (containerWidth < window.innerWidth * 0.4 || graphSectionWidth === '40vw') d3.select('#graph-filters').style('display', 'none')
            // else d3.select('#graph-filters').style('display', 'flex')
            document.getElementById("graph-group").style.height = fullHeight - filterHeight - margin + 'px'
            const containerHeight = sizeLabelArea()
            document.getElementById("graph-container").style.height = document.getElementById("graph-group").clientHeight - filterHeight - margin + 'px'

            const outerWidth = containerWidth - margin * 2
            const outerHeight = containerHeight
            const innerWidth = outerWidth - chartMargin.left - chartMargin.right
            const innerHeight = outerHeight - chartMargin.top - chartMargin.bottom

            d3.select("#graph")
                .attr("width", outerWidth)
                .attr("height", outerHeight)
                .attr("viewBox", `${-chartMargin.left} ${-chartMargin.top} ${outerWidth} ${outerHeight}`)

            d3.select("#clip rect")
                .attr("width", innerWidth)
                .attr("height", innerHeight)

            // graph ticks
            const ticks1 = ((extent[1] - extent[0]) / (Math.round((extent[1] - extent[0]) / 10))) * Math.round((extent[1] - extent[0]) / 10)
            const ticks2 = innerWidth < 400 ? Math.round(innerWidth / 60) : ticks1 < 10 || !ticks1 ? Math.round(extent[1] - extent[0]) : 10
            const ticks = { one: ticks1, two: ticks2 }

            // draw graph
            const yLabel = countType === 'prevalence' ? 'Prevalence' : 'Incidence'
            const plotData = countType === 'prevalence' ? prevalenceData : incidenceData

            getGraph(plotData, innerWidth, innerHeight, ticks, 'plot')
            drawAxisLabels(innerWidth, innerHeight, chartMargin, "Year", yLabel)
        }
    }, [prevalenceData,incidenceData,graphSectionWidth,openFilters,extent,hovered,labelsOpen])

    // LAB VALUES
    useEffect(()=>{
        if (countType === 'measurement' && measurementData.length > 0) {
            const chartMargin = { top: 0, right: 0, bottom: 60, left: 50 }
            const fullHeight = document.getElementById('graph-section-container').clientHeight
            const filterHeight = 150 + margin
            const containerWidth = document.getElementById('graph-section').clientWidth
            // if (containerWidth < window.innerWidth * 0.4 || graphSectionWidth === '40vw') d3.select('#graph-filters').style('display', 'none')
            // else d3.select('#graph-filters').style('display', 'flex')
            document.getElementById("graph-group").style.height = fullHeight - filterHeight - margin + 'px'
            const containerHeight = sizeLabelArea()
            document.getElementById("graph-container").style.height = document.getElementById("graph-group").clientHeight - filterHeight - margin + 'px'

            const outerWidth = containerWidth - margin * 2
            const outerHeight = containerHeight
            const innerWidth = outerWidth - chartMargin.left - chartMargin.right
            const innerHeight = outerHeight - chartMargin.top - chartMargin.bottom

            const svg = d3.select("#histogram")
                .attr("width", outerWidth)
                .attr("height", outerHeight)
                .attr("viewBox", `0 0 ${outerWidth} ${outerHeight}`)

            const chart = svg.selectAll(".chart-content")
                .data([null])
                .join("g")
                .attr("class", "chart-content")
                .attr(
                    "transform",
                    `translate(${chartMargin.left}, ${chartMargin.top})`
                )

            chart.selectAll(".axis-grid")
                .data([null])
                .join("g")
                .attr("class", "axis-grid")

            chart.selectAll(".x")
                .data([null])
                .join("g")
                .attr("class", "x axis-grid num bucket-label")

            chart.selectAll(".y")
                .data([null])
                .join("g")
                .attr("class", "y axis num")

            const filteredData = measurementData.filter(d => +d.n_events > 0)

            const totalsByConcept = d3.rollup(filteredData, v => d3.sum(v, d => +d.n_events), d => d.tagged_conceptid)
            const concepts = Array.from(totalsByConcept)
                .filter(([, total]) => total > 0)
                .map(([id]) => id)

            const key = b => { const { lo } = parseBucket(b); return Number.isNaN(lo) ? Infinity : lo }
            const buckets = Array.from(new Set(filteredData.map(d => d.measured_value_bucket)))
                .sort((a, b) => { const ka = key(a), kb = key(b); return ka < kb ? -1 : ka > kb ? 1 : 0 })

            // const concepts = Array.from(new Set(filteredData.map(d => d.tagged_conceptid)))

            const scaleX = d3.scaleBand()
                .domain(buckets)
                .range([0, innerWidth])
                .padding(0.15)

            const bucketTotals = d3.rollup(
                filteredData,
                v => d3.sum(v, d => +d.n_events),
                d => d.measured_value_bucket
            )

            const maxY = d3.max(
                buckets,
                bucket => bucketTotals.get(bucket) || 0
            ) || 0  

            const scaleY = d3.scaleLinear()
                .domain([0, maxY * 1.05 || 1])
                .range([innerHeight, 0])
                .nice()

            console.log(filteredData[0])
            const unit = filteredData[0]?.unit ?? ""
            drawAxes(scaleX, scaleY, innerWidth, innerHeight, null, "bucket");
            drawHistogram(filteredData, scaleX, scaleY, concepts); 
            drawHistogramRuler(scaleX, innerWidth, innerHeight); 
            drawAxisLabels(innerWidth,innerHeight,chartMargin,unit ? `Measured value (${unit})` : "Measured value","Record counts",'bucket')
        }
    },[measurementData,graphSectionWidth,openFilters,labelsOpen])

    useEffect(() => {
        layoutUpset()
    }, [upsetZoomedOut])

    // when a single concept is hovered anywhere, highlight every upset intersection containing it
    useEffect(() => {
        if (countType !== 'person' || upsetBarHoveredRef.current) return
        if (d3.selectAll('.upsets').empty()) return
        if (hovered.length === 1) highlightUpsetConcept(upsetConceptId(hovered[0]))
        else highlightUpset(null)
    }, [hovered])

    useEffect(() => {
        window.addEventListener('resize', drawUpset) 
        return () => window.removeEventListener('resize', drawUpset)
    }, [])

    const orderedConcepts = useMemo(() => {
        if (stackOrder !== 'size' || !stackData || stackData.length === 0) return selectedConcepts
        const total = c => d3.sum(stackData, row => row[c.name] ?? 0)
        return [...selectedConcepts].sort((a, b) => total(b) - total(a))
    }, [selectedConcepts, stackData, stackOrder])

    // LABELS
    useEffect(()=> {
        const groups = d3.group(orderedConcepts, d => d.name)
        function getNode(name) {return nodes.find(n => n.name === name) ? nodes.find(n => n.name === name) : nodes.map(n => n.mappings).flat().find(n => n.name === name)}

        function setActionsVisible(el, show) {
            const label = d3.select(el)
            label.select('.label-meta').transition().duration(200)
                .style('opacity', show ? 0 : 1)
            label.select('.label-icons').transition().duration(200)
                .style('opacity', show ? 1 : 0)
            // hidden icons shouldn't catch clicks
            label.select('.label-icons').style('pointer-events', show ? 'auto' : 'none')
        }

        function bindLabelEvents(sel) {
            sel.on('mouseenter', (e, d) => {
                    const el = e.currentTarget
                    setActionsVisible(el, true)
                    el.hoverStateTimeout = setTimeout(() => setHovered([d[0]]), 800)
                })
                .on('mouseleave', (e, d) => {
                    const el = e.currentTarget
                    clearTimeout(el.hoverStateTimeout)
                    if (!showConfirmation) setActionsVisible(el, false)
                    setHovered([])
                })
                // .on('click', (e, d) => {
                //     if (rootConcepts.includes(d[0])) return
                //     showActionLabel('', 'leave')
                //     showConfirmationPopup(d[0], 'enter', e)
                // })
        }

        function bindActions(labels) {
            labels.each(function (d) {
                const name = d[0]
                const node = getNode(name)
                const label = d3.select(this)

                label.select('.label-closed-eye')
                    .style('display', node && !inclusions.includes(name) && (node.record_counts !== 0 || isLeaf(node)) && !node.leaf && node.levels !== '-1' ? 'inline-block' : 'none')
                    .on('mouseover', e => {
                        d3.select(e.currentTarget).transition().style('opacity', 1)
                        const el = e.currentTarget
                        el.__hoverTimeout__ = setTimeout(() => showActionLabel('Show concept', 'enter', e), 1200)
                    })
                    .on('mouseout', e => {
                        d3.select(e.currentTarget).transition().style('opacity', 0.3)
                        clearTimeout(e.currentTarget.__hoverTimeout__)
                        showActionLabel('', 'leave', e)
                    })
                    .on('click', e => {
                        e.stopPropagation()
                        clearTimeout(e.currentTarget.__hoverTimeout__)
                        showActionLabel('', 'leave')
                        updateConcepts(getNewInclusions(node, 'show'))
                    })

                label.select('.label-eye')
                    .style('display', !node ? 'none'
                        : (((countType === 'record' && node.record_counts === 0) || (countType === 'person' && node.person_counts === 0)) && !node.leaf) || node.levels === '-1' ? 'none'
                        : !inclusions.includes(name) && !node.leaf ? 'none' : 'inline-block')
                    .on('mouseover', e => {
                        const el = e.currentTarget
                        el.__hoverTimeout__ = setTimeout(() => showActionLabel('Hide concept', 'enter', e), 1200)
                    })
                    .on('mouseout', e => {
                        clearTimeout(e.currentTarget.__hoverTimeout__)
                        showActionLabel('', 'leave', e)
                    })
                    .on('click', e => {
                        e.stopPropagation()
                        clearTimeout(e.currentTarget.__hoverTimeout__)
                        showActionLabel('', 'leave')
                        updateConcepts(getNewInclusions(node, 'hide'))
                    })

                label.select('.label-search')
                    .style('display', rootConcepts.includes(name) ? 'none' : 'inline-block')
                    .on('mouseover', e => {
                        const el = e.currentTarget
                        el.__hoverTimeout__ = setTimeout(() => showActionLabel('Select concept', 'enter', e), 1200)
                    })
                    .on('mouseout', e => {
                        clearTimeout(e.currentTarget.__hoverTimeout__)
                        showActionLabel('', 'leave', e)
                        showConfirmationPopup(name, 'leave', e)
                    })
                    .on('click', e => {
                        e.stopPropagation()
                        clearTimeout(e.currentTarget.__hoverTimeout__)
                        showActionLabel('', 'leave')
                        showConfirmationPopup(name, 'enter', e)
                    })
            })
        }

        function updateLabels(groups) {
            d3.select('#graph-labels').selectAll('.labels').data(groups, d => d[0])
                .join(enter => {
                    const labels = enter.append('div')  
                        .classed('labels btn marginRight', true) 
                        .attr('id', d => 'label-' + d[0])
                        .style('background-color','white')
                        .style('box-shadow', d => rootConcepts.includes(d[0]) ? 'var(--shadow-lift)' : 'var(--shadow-soft)')   // root: its purple border replaces the grey ring
                        .style('border', d => rootConcepts.includes(d[0]) ? '1px solid #7728ED' : 'none')
                        .style('border-radius', '20px')
                        .style('transition','0.5s opacity')
                        .style('opacity', d => hovered.length > 0 && !hovered.includes(d[0]) ? 0.2 : 1)
                    labels.append("div")
                        .classed('label-circle', true)
                        .attr("id", d => "label-circle-" + d[0])
                        .style('background', d => {
                            if (!getConceptInfo(d[0]).standard_concept) {
                                let colorVar = colorList[d[0]]
                                return "repeating-linear-gradient(-45deg, transparent, transparent 0.5px, "+ colorVar + " 0.5px," + colorVar + " 2px)"
                            } else {return "none"}    
                        })
                        .style("background-color", d => {
                            if (getConceptInfo(d[0]).standard_concept) {
                                return colorList[d[0]]
                            } else {return "none"}
                        }) 
                    bindLabelEvents(labels)
                    const text = labels.append('div')
                        .style('display', 'flex')
                        .style('align-items', 'center')
                        .style('margin-bottom', '1px')
                    text.append('tspan')
                        .classed('label-text selectedText marginRight', true)
                        .attr('id', d => 'label-text-' + d[0])
                        .html(d => getConceptInfo(d[0]).concept_name)

                    const swap = text.append('span')
                        .classed('label-swap', true)
                        .style('display', 'inline-grid')
                        .style('align-items', 'center')

                    const meta = swap.append('span')
                        .classed('label-meta', true)
                        .style('grid-area', '1 / 1')
                        .style('white-space', 'nowrap')
                    meta.append('tspan')
                        .classed('label-code marginRight num', true)
                        .attr('id', d => 'label-code-' + d[0])
                        .style('font-weight', 500)
                        .html(d => getConceptInfo(d[0]).concept_code)
                    meta.append('tspan')
                        .classed('label-vocab', true)
                        .attr('id', d => 'label-vocab-' + d[0])
                        .html(d => getConceptInfo(d[0]).vocabulary_id)

                    const icons = swap.append('span')
                        .classed('label-icons', true)
                        .style('grid-area', '1 / 1')
                        .style('display', 'flex')
                        .style('align-items', 'center')
                        .style('opacity', 0)
                        .style('pointer-events', 'none')
                        .style("z-index",500)
                    icons.append('img')
                        .classed('label-eye icon marginRight eye', true)
                        .attr('src', openedEye)
                        .style('margin-left','6px')
                    icons.append('i')
                        .classed('label-search fa fa-search iconLg marginRight', true)
                        .style('transform', 'scaleX(-1)')

                    const right = labels.append('div')
                        .classed('label-right', true)
                        .style('display', 'flex')
                        .style('align-items', 'center')
                    right.append('img')
                        .classed('label-closed-eye icon marginRight eye', true)
                        .attr('src', closedEye)
                        .style('opacity', 0.3)

                    bindActions(labels)
                    return labels  
                }, update => {
                    update
                        .style('border', d => rootConcepts.includes(d[0]) ? '1px solid #7728ED' : 'none')
                        .style('opacity', d => hovered.length > 0 && !hovered.includes(d[0]) ? 0.2 : 1)
                    bindLabelEvents(update)
                    bindActions(update)
                    return update   
                },exit => exit.remove())  
        }
        updateLabels(groups)
    },[orderedConcepts,hovered])

    useEffect(() => {
        const FADE = 0.8 
        const fade = c => d3.interpolateRgb(c, '#fff')(FADE)
        const fade2 = c => d3.interpolateRgb(c, '#fff')(0.5)
        const dim = id => hovered.length > 0 && !hovered.includes(id)

        d3.selectAll('.area-path').attr('opacity', d => dim(d.key) ? 0.2 : 1)

        if (!graphHover) d3.selectAll('.histogram-segment').attr('opacity', d => dim(d.id) ? 0.2 : 1)

        d3.selectAll('.year-line')
            .attr('stroke', hovered.length > 0 ? fade2('#c9c9d5') : '#c9c9d5')

        d3.selectAll('.concept-stack')
            .attr('fill', d => {
                const id = parseInt(d.key.replace(/\D/g, ''))
                return dim(id) ? fade(colorList[id]) : colorList[id]
            })
    }, [hovered])

    // scroll to label
    useEffect(() => {
        if (hovered.length !== 1) return
        const container = document.getElementById('graph-labels')
        const label = document.getElementById('label-' + hovered[0])
        if (!container || !label) return

        const PAD = 8 // breathing room so the shadow isn't clipped

        const c = container.getBoundingClientRect()
        const l = label.getBoundingClientRect()

        // visible area, excluding borders and scrollbars
        const visibleTop = c.top + container.clientTop
        const visibleBottom = visibleTop + container.clientHeight

        if (l.top - PAD < visibleTop) {
            container.scrollTo({
                top: container.scrollTop - (visibleTop - (l.top - PAD)),
                behavior: 'smooth'
            })
        } else if (l.bottom + PAD > visibleBottom) {
            container.scrollTo({
                top: container.scrollTop + ((l.bottom + PAD) - visibleBottom),
                behavior: 'smooth'
            })
        }
    }, [hovered])

    useEffect(() => {
        if (d3.select('#graph').select('defs').empty()) {
            const defs = d3.select('#graph').append('defs')
            defs.append('svg:clipPath')
                .attr('id', 'clip')
                .append('svg:rect')
                .attr('x', 0)
                .attr('y', 0)
        }
    }, [])

    return (
        <div id = "graph-section">
            <div id = "filter-tooltip" style = {{borderRadius: '4px'}} className = 'toolTip dropShadow'>
                <div style = {{paddingBottom:2}} id = "filter-name"></div>
                <div className = 'num' id = "filter-value"></div>    
            </div>
            <div id = 'annotation-tooltip' style = {{borderRadius: '4px'}} className = 'toolTip dropShadow'>
                <p id = "annotation-name"></p>
                <p className = "selectedText num" style = {{paddingTop:2}} id = 'annotation-value'></p>   
            </div>
            <div id = 'upset-tooltip' style = {{borderRadius: '4px'}} className = 'toolTip dropShadow'>
                <p id = "upset-name"></p>
                <p className = "selectedText num" style = {{paddingTop:2}} id = 'upset-value'></p>   
            </div>
            <div id = "graph-section-container">
                <div className = "selectionsContainer removeLeftShadow">
                    <div id = "year-filter">
                        {rootExtent && document.getElementById('graph-section-container') && (
                            <YearFilter
                                minYear={rootExtent[0]}
                                maxYear={rootExtent[1]}
                                yearSelection={yearSelection}
                                setYearSelection={setYearSelection}
                                width={document.getElementById('graph-section-container').clientWidth - 265}   // room for the title and year inputs on the left
                                resetZoom = {resetZoom}
                            />
                        )}    
                    </div>
                    <div className = 'filters' id = "graph-filters">
                        <div className = "filterContainerVert" id = "gender-container" style = {{display: filterData.gender ? filterData.gender.length === 0 ? 'none' : 'flex' : 'none'}}>
                            {filterTitle('Sex', genderSummary(), () => setGraphFilter(prev => ({...prev, gender: [-1]})))}
                            <div className = "filterFlex" id = 'gender-filter'>
                                <div className = "filter-viz" id = "gender-viz"><svg id = "gender-svg"></svg></div>
                                <div className = "flex band-track" id = "gender-labels"></div>
                            </div>
                            <div className = 'dropdownContainer' id = "gender-collapsed" style = {{visibility:'hidden',height:0}}>
                                <div className = "dropdownHeader btn" id = "header-gender" onClick = {() => toggleDropdown('gender')}>
                                    <div className = "dropdownTitle dropdownTitleScrollable" id = 'gender-selections'></div>
                                    <FontAwesomeIcon className = "dropBtn icon" id = 'open-gender' icon={faCaretDown} style = {{display:'block'}}/>
                                    <FontAwesomeIcon className = "dropBtn icon" id = 'close-gender' icon={faCaretUp} style = {{display:'none'}}/>
                                </div>
                                <div className = "dropdownContent dropShadow" id = "dropdown-gender" style = {{left:2}}></div>
                            </div>
                        </div>

                        <div className = "filterContainerVert" id = "age-container" style = {{display: filterData.age ? filterData.age.length === 0 ? 'none' : 'flex' : 'none'}}>
                            {filterTitle('Age', ageSummary(), () => setGraphFilter(prev => ({...prev, age: [-1]})))}
                            <div className = "filterFlex btn" id = "age-filter" onMouseDown = {(e) => ageBrush(e,'down')} onMouseUp = {(e) => ageBrush(e,'up')} onMouseMove = {(e) => ageBrush(e,'move')}>
                                <div className = "filter-viz" id = "age-viz"></div>
                                <div className = "flex band-track" id = "age-labels"></div>
                            </div>
                            <div className = 'dropdownContainer' id = "age-collapsed" style = {{visibility:'hidden',height:0}}>
                                <div className = "dropdownHeader btn" id = "header-age" onClick = {() => toggleDropdown('age')}>
                                    <div className = "dropdownTitle dropdownTitleScrollable" id = 'age-selections'></div>
                                    <FontAwesomeIcon className = "dropBtn icon" id = 'open-age' icon={faCaretDown} style = {{display:'block'}}/>
                                    <FontAwesomeIcon className = "dropBtn icon" id = 'close-age' icon={faCaretUp} style = {{display:'none'}}/>
                                </div>
                                <div className = "dropdownContent dropShadow" id = "dropdown-age" style = {{left:2}}></div>
                            </div>
                        </div> 

                        <div className = "filterContainerVert" id = "source-container" style = {{display: filterData.source ? filterData.source.length === 0 ? 'none' : 'flex' : 'none',borderRight:'none',flexGrow:1}}>
                            {filterTitle('Visit type', sourceSummary(), () => setGraphFilter(prev => ({...prev, source: [-1]})))}
                            <div className = "filterFlex" style = {{width:'100%',alignItems:'flex-start'}}>
                                <div className = "filter-viz filterFlex" id = "source-viz" style = {{width:'100%',alignItems:'flex-start'}}></div>
                                <div className = 'dropdownContainer' id = "source-collapsed" style = {{visibility:'hidden',height:0}}>
                                    <div className = "dropdownHeader btn" id = "header-sources" 
                                        onClick = {() => {
                                            if (d3.select('#open-sources').style('display') === 'block') {
                                                d3.select('#open-sources').style('display', 'none')
                                                d3.select('#close-sources').style('display', 'block') 
                                                d3.select('#dropdown-sources').style('visibility','visible')
                                            } else {
                                                d3.select('#open-sources').style('display', 'block')
                                                d3.select('#close-sources').style('display', 'none')  
                                                d3.select('#dropdown-sources').style('visibility','hidden')
                                            }
                                        }}>
                                        <div className = "dropdownTitle dropdownTitleScrollable" id = 'source-selections'></div>
                                        <FontAwesomeIcon className = "dropBtn icon" id = 'open-sources' icon={faCaretDown} style = {{display:'block'}}/>
                                        <FontAwesomeIcon className = "dropBtn icon" id = 'close-sources' icon={faCaretUp} style = {{display:'none'}}/>     
                                    </div>   
                                    <div className = "dropdownContent dropShadow" id = "dropdown-sources" style = {{left:2}}></div> 
                                </div>
                            </div>
                        </div> 

                        <div className = 'flex btn' id = 'open-btn' style = {{display:'none',position:'absolute',right:'0.75em',top:10}} 
                            onClick = {() => {
                                d3.selectAll('.filter-viz').style('display', 'flex')
                                d3.select('#source-collapsed').style('visibility','hidden').style("height",0)
                                d3.select('#open-btn').style('display', 'none')
                                d3.select('#close-btn').style('display', 'flex')
                                setOpenFilters(true)
                            }}>
                            <p className = "textBtn" style = {{paddingRight:8}}>Expand filters</p>
                            <FontAwesomeIcon className = "filters-chevron" icon={faChevronDown} />    
                        </div>
                        <div className = 'flex btn' id = 'close-btn' style = {{display:'flex',position:'absolute',right:'0.75em',top:10}} 
                            onClick = {() => {
                                d3.selectAll('.filter-viz').style('display', 'none')
                                d3.select('#source-collapsed').style('visibility','visible').style('height','auto')
                                d3.select('#open-btn').style('display', 'flex')
                                d3.select('#close-btn').style('display', 'none')
                                setOpenFilters(false)
                            }}>
                            <p className = 'textBtn' style = {{paddingRight:8}}>Collapse filters</p>
                            <FontAwesomeIcon className = "filters-chevron open" icon={faChevronDown} />   
                        </div>
                    </div>     
                </div>
                <div className = 'flex' id = 'graphContainer' style = {{position: 'relative',flexDirection:'column'}}>
                    {/* <div className = 'toggle toggleSm' id = "viz-toggle" style = {{marginTop: '1em',display: countType === 'person' ? 'flex' : 'none'}}>
                        <div className = 'mainBtn slider' id='slider-viz'>''</div>
                        <div className = 'btn toggle-itm' id = 'upset-toggle' onClick={() => {setPersonVizType('upset');moveSlider(0,100,'viz') }} style = {{fontWeight:personVizType === 'upset' ? 500 : 400,color:personVizType === 'upset' ? '#1d1d23' : '#565867'}}>Intersections</div>
                        <div className = 'btn toggle-itm' id = 'prevalence-toggle' onClick={() => {setPersonVizType('prevalence');moveSlider(1,100,'viz') }} style = {{fontWeight:personVizType === 'prevalence' ? 500 : 400,color:personVizType === 'prevalence' ? '#1d1d23' : '#565867'}}>Prevalence</div>
                        <div className = 'btn toggle-itm' id = 'incidence-toggle' onClick={() => {setPersonVizType('incidence');moveSlider(2,100,'viz') }} style = {{fontWeight:personVizType === 'incidence' ? 500 : 400,color:personVizType === 'incidence' ? '#1d1d23' : '#565867'}}>Incidence</div>
                    </div>   */}
                    {(graphLoading) && 
                        <div id = 'graph-loading-container'>
                        <div className = "graphLoading">
                            <div id = "loading-animation" class="lds-grid" style = {{visibility: 'visible'}}><div></div><div></div><div></div><div></div><div></div><div></div><div></div><div></div><div></div></div>
                            <p id = "graph-loading-text">{'Loading graph'}</p>
                        </div>
                    </div>}    
                    <div id = "graph-group" style = {{display: !graphLoading ? 'block' : 'none',position:'relative'}}>
                        <div id = "graph-subheader" style = {{flexDirection:'column', alignItems:'stretch'}}>
                            <div className = "margin" id = "graph-labels"></div>
                            <div id = "labels-handle" title = {labelsOpen ? 'Pull up to collapse' : 'Pull down to expand'}
                                onPointerDown = {startLabelsDrag}
                                onPointerMove = {moveLabelsDrag}
                                onPointerUp = {endLabelsDrag}
                                onPointerCancel = {endLabelsDrag}
                                style = {{height:12, display:'flex', justifyContent:'center', alignItems:'center', cursor:'ns-resize', touchAction:'none'}}>
                                <div style = {{width:36, height:4, borderRadius:2, background:'#d2d2d9'}} />
                            </div>
                        </div>
                        <div id = "graph-container" ref={graphContainerRef} style = {{display: (countType === 'record' || countType === 'prevalence' || countType === 'incidence' || countType === 'measurement') && !graphLoading ? 'block' : 'none',position:'relative'}}>
                            <div className = 'flex' id = "rootline-container">
                                <div className = {`btn flex ${yearSelection ? "filterActive" : "selectedText"}`} onMouseEnter = {()=>d3.select('#reset-year-graph').style('color','#565867')} onMouseLeave = {()=>d3.select('#reset-year-graph').style('color','#c9c9d5')} style = {{padding: '4px 8px 4px 8px',borderRadius: '4px',marginBottom:4}} onClick = {() => resetZoom()}>
                                    <p className = 'filterLabel'>{extent && extent[0]+'-'+extent[1]}</p>
                                    <FontAwesomeIcon style = {{display: yearSelection ? 'block' : 'none'}} className = "resetFilter fa-solid icon" id = "reset-year-graph" icon={faX} />
                                </div>
                                <div className="flex" style={{gap: 10,display: countType === 'record' ? 'flex' : 'none'}}>
                                    {splitGroups && <div className = "flex split-switch-container" title = "Show each hierarchy in its own panel with its own y-axis">
                                        <p className = {`order-label ${splitOn ? 'on' : ''}`}>Split view</p>
                                        <label className = "rootline-switch">
                                            <input type = "checkbox" checked = {splitOn} onChange = {e => setSplitPref(e.target.checked ? 'on' : 'off')} />
                                            <span className = "rootline-slider"></span>
                                        </label>
                                    </div>}
                                    <p className = "order-label">Order by</p>
                                    <div className = 'toggle' id = "order-toggle">
                                        <div className = 'mainBtn slider' id = 'slider-order'>''</div>
                                        <div className = 'btn toggle-itm' role = 'button' aria-pressed = {stackOrder === 'hierarchy'} id = 'order-hierarchy' onClick = {() => setStackOrder('hierarchy')} style = {{fontWeight: stackOrder === 'hierarchy' ? 500 : 400, color: stackOrder === 'hierarchy' ? '#1d1d23' : '#565867'}}>Hierarchy</div>
                                        <div className = 'btn toggle-itm' role = 'button' aria-pressed = {stackOrder === 'size'} id = 'order-size' onClick = {() => setStackOrder('size')} style = {{fontWeight: stackOrder === 'size' ? 500 : 400, color: stackOrder === 'size' ? '#1d1d23' : '#565867'}}>Size</div>
                                    </div>
                                </div>
                                <div className='flex' style = {{display: countType === 'record' ? 'flex' : 'none'}}>
                                    <div className = 'flex btn' style = {{pointerEvents:showRootLine ? 'all' : 'none'}} onMouseEnter={() => {setHovered(['rootline'])}} onMouseLeave={() => {setHovered([])}}>
                                        <img className = 'marginRightLg' id = "rootline-icon" style = {{opacity:showRootLine ? 1 : 0.3}} src={rootLineIcon} alt="root descendants line icon"/>
                                        <p className={`marginRight ${showRootLine ? 'selectedText' : ''}`} style = {{color:showRootLine ? '#1d1d23' : '#565867'}}>Total Descendant Counts</p>    
                                    </div>
                                    <label className="rootline-switch">
                                        <input
                                            type="checkbox"
                                            checked={showRootLine}
                                            onChange={() => setShowRootLine(prev => !prev)}
                                        />
                                        <span className="rootline-slider"></span>
                                    </label>
                                </div> 
                            </div>
                            <svg id = "graph" style = {{display: countType === 'record' || countType === 'prevalence' || countType === 'incidence' ? 'block' : 'none', overflow: 'visible'}}>
                                <g className = "brush"></g>
                                <g className = "x-grid"></g>
                                <g className = "axis-grid"></g>
                                <g className = "x axis axis-grid num"></g>
                                <g className = "y axis num"></g>
                                <g className = "axis-base"></g>
                                <g id = "graph-stack"></g>
                                <g id = "graph-line"></g>
                                <circle id = "focus"></circle>
                            </svg>
                            <svg id="histogram" style = {{overflow:'visible',display: countType === 'measurement' ? 'block' : 'none'}}></svg>
                        </div> 
                        <div id="upset-container" ref={upsetContainerRef} style={{ display: countType === 'person' && !graphLoading ? 'block' : 'none', position: 'relative', overflow: 'hidden', width: '100%', height: '100%' }}>
                            {((upsetOverflowing || upsetZoomedOut) && (countType === 'person')) && (
                                <div className='btn greyBtn' 
                                    style = {{zIndex:2000,position:'absolute',top: 0, left: 0,marginTop:'1em'}}
                                    onClick={() => setUpsetZoomedOut(prev => !prev)}>
                                    {upsetZoomedOut ? 'Reset zoom' : 'Zoom to fit'}
                                </div>
                            )}  
                            <div
                                id="upset-plot-wrapper"
                                ref={upsetWrapperRef}
                                style={{ display: 'flex', alignItems: 'flex-start', transformOrigin: 'top left' }}
                            >
                                <div id="upset-left-panel" style={{ flex: '0 0 auto' }}>
                                    <svg id="upset-left-svg">
                                        <g id="upset-left-content">
                                            {/* <g id="y-axis-layer"></g> */}
                                            <g id="sets-layer"></g>
                                        </g>
                                    </svg>
                                </div>

                                <div
                                    id="upset-right-panel"
                                    ref={upsetScrollRef}
                                    onScroll={updateUpsetScrollHints}
                                    style={{ flex: '0 0 auto', overflowY: 'hidden' }}
                                >
                                    <svg id="upset-right-svg">
                                        <g id="upset-right-content">
                                            <g id="upsets-layer"></g>
                                            <g id="types-layer"></g>
                                        </g>
                                    </svg>
                                </div>
                            </div>

                            {/* scroll affordance */}
                            <div
                                style={{
                                    display: showRightHint ? 'block' : 'none',
                                    position: 'absolute', top: 0, right: 0, bottom: 0, width: 32,
                                    background: 'linear-gradient(to right, rgba(255,255,255,0), rgba(255,255,255,0.95))',
                                    pointerEvents: 'none'
                                }}
                            />
                            <div
                                style={{
                                    display: showLeftHint ? 'block' : 'none',
                                    position: 'absolute', top: 0,
                                    left: upsetNaturalSizeRef.current?.leftWidth ?? 0,
                                    bottom: 0, width: 32,
                                    background: 'linear-gradient(to left, rgba(255,255,255,0), rgba(255,255,255,0.95))',
                                    pointerEvents: 'none'
                                }}
                            />
                        </div>   
                        {/* <div id="histogram-container" style={{ display: countType === 'measurement' && !graphLoading ? 'block' : 'none', position: 'relative', overflow: 'visible', width: '100%', height: '100%' }}>
                            <svg id="histogram"></svg>
                        </div>  */}
                    </div> 
                </div>
            </div>  
        </div>    
    )
}

export default GraphSection;