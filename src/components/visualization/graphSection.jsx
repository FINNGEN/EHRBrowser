import React, { useEffect, useLayoutEffect, useRef, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faArrowLeft, faLessThanEqual, faThumbtack } from '@fortawesome/free-solid-svg-icons'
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
import { setHoverTitle } from '../../hoverTitle'
import LoadingSpinner from '../loadingSpinner'

// MAGNITUDE ROWS
const MAX_MAGNITUDE_ROWS = 3
// a new magnitude row starts when an item is this many times smaller than its group's largest. Hierarchies are few
// and large, so a smaller gap already squashes the smaller ones; concepts use the wider 10x
const MAGNITUDE_RATIO = 10
const HIERARCHY_MAGNITUDE_RATIO = 4
// record counts layout: header strip above each chart, a row's own x-axis and the gap below it
const STRIP_H = 24
const ROW_AXIS_H = 22
const ROW_GAP = 10
// small multiples (hierarchy / concept views)
const GRID_GAP = 12          // between cards and between rows
const CARD_MIN_W = 280       // roughly 3 cards across at the usual graph width
const CARD_MIN_H = 90        // cards shrink to fit the graph area; only below this does the grid scroll
// y-axis tick count for a chart of height h: about one tick per 30px, at least 2
const yTickCount = h => Math.max(2, Math.min(5, Math.floor(h / 30)))
const CARD_HEADER_H = 28
const RAIL_W = 64            // magnitude rows: the row's chip and y-axis
const SCROLLBAR_W = 12       // room kept for the vertical scrollbar
const GRID_BOTTOM_GAP = 8    // between the card grid and the bottom of the graph pane
const CARD_MARGIN = { top: 6, right: 10, bottom: 20 }   // card chart margins (left depends on whether it has its own y-axis)
// concept view: a column per hierarchy holding 2+ cards across (as many as fit); bands (one, or one per magnitude group) run across the columns
const CONCEPT_CARD_MIN_W = 110
const CONCEPT_CARD_MAX_W = 260
const CONCEPT_CARD_TARGET_W = 200   // cards across per column: as many of about this width as fit (at least 2)
const CONCEPT_CARD_HEADER_H = 20  // concept cards: the concept's name and code above the chart
const CONCEPT_CARD_MARGIN = { top: 2, right: 4, bottom: 6, left: 4 }   // concept cards: no year labels, so little margin
const BAND_CHIP_ROOM = 20 // concept view: room above each band for its rail pill (the band itself hugs its cards)
const READOUT_H = 18      // concept view: the hovered card's name line under the controls (always kept, so nothing jumps)
const CONCEPT_COL_GAP = 32       // between hierarchy columns (a divider runs down the middle)
const CONCEPT_CARD_GAP = 8       // between the cards across in a column (lines of cards are GRID_GAP apart)
const CONCEPT_HEADER_H = 26      // the sticky row of column headers
const BAND_PAD = 3               // inside each band, above and below its cards
// concept view, zoomed to fit: every concept as a small area chart, sized so the whole set fits the pane
const FIT_ASPECT = 0.62          // mini chart height / width
const FIT_MIN_W = 40             // smallest mini; below this the grid scrolls vertically instead
const FIT_MAX_W = 200
const FIT_CARD_GAP = 4           // between minis
const FIT_GROUP_GAP = 18         // between hierarchies on a line
const FIT_LABEL_H = 15           // the hierarchy's name above its first mini on each line
const FIT_LINE_GAP = 6           // between wrapped lines in a band
const FIT_BAND_GAP = 16          // between magnitude bands
const FIT_RANGE_W = 56           // room for the shared y range (no magnitude rows), top right
// group items ({ id, peak }) by size: largest first, an item joins the current group while the group's largest
// peak is under `ratio` times its own, otherwise it starts a new group. Past MAX_MAGNITUDE_ROWS groups, the smallest are merged
// into the last one.
function groupByMagnitude(items, ratio = MAGNITUDE_RATIO) {
    const groups = []
    ;[...items].sort((a, b) => b.peak - a.peak).forEach(item => {
        const g = groups[groups.length - 1]
        if (g && g.peak / Math.max(item.peak, 1) < ratio) g.items.push(item)
        else groups.push({ peak: item.peak, items: [item] })
    })
    while (groups.length > MAX_MAGNITUDE_ROWS) {
        const last = groups.pop()
        groups[groups.length - 1].items.push(...last.items)
    }
    groups.forEach(g => { g.min = d3.min(g.items, d => d.peak) })
    return groups
}
// chip text for a set of peaks: their actual range to 2 significant figures, e.g. "3.2k–30k"
// (magnitude rows never overlap; a single peak shows just that value)
function peakRangeLabel(min, max) {
    const fmt = d3.format('.2~s')
    const lo = fmt(min), hi = fmt(max)
    return lo === hi ? hi : lo + '–' + hi
}


// concept view: pin / unpin a concept (shown on hover, and always on the pinned card); doesn't open the card
function PinButton({ pinned, onClick }) {
    return (
        <span className = {`btn pin-btn ${pinned ? 'on' : ''}`} role = "button" aria-pressed = {pinned}
            title = {pinned ? 'Unpin' : 'Pin to compare with every graph'}
            onMouseDown = {e => e.stopPropagation()}
            onClick = {e => { e.stopPropagation(); onClick() }}>
            <FontAwesomeIcon icon = {faThumbtack} />
        </span>
    )
}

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

    // SPLIT BY / MAGNITUDE ROWS (record counts)
    // Split by: 'combined' (one stacked chart), 'hierarchy' (one chart per root's hierarchy), 'concept' (one chart per concept).
    // Magnitude rows: split the current view into rows of similar-sized items (see groupByMagnitude).
    // Both are kept when the roots change; 'hierarchy' falls back to 'combined' while there's only one hierarchy.
    const [splitByPref, setSplitByPref] = useState('combined')
    const [magnitudePref, setMagnitudePref] = useState(false)
    // each root's hierarchy (itself, its descendants and their mappings) among the plotted concepts
    const hierarchies = useMemo(() => {
        if (!rootConcepts || !fullTree.nodes || !stackData) return []
        const nodeMap = new Map(fullTree.nodes.map(n => [n.name, n]))
        const keys = selectedConcepts.map(c => c.name)
        return rootConcepts.map(r => {
            const desc = new Set(nodeMap.get(r)?.descendants || [])
            desc.add(r)
            const mapped = new Set()
            desc.forEach(dn => (nodeMap.get(dn)?.mappings || []).forEach(m => mapped.add(m.name ?? m)))
            const rootKeys = keys.filter(k => desc.has(k) || mapped.has(k))   // a shared concept goes in every hierarchy it belongs to
            const peak = d3.max(stackData, row => d3.sum(rootKeys, k => row[k] ?? 0)) || 0
            return { root: r, keys: rootKeys, peak }
        }).filter(h => h.keys.length > 0)
    }, [rootConcepts, fullTree, stackData, selectedConcepts])
    // each plotted concept's peak over the full year range (stackData holds every year; zooming only changes the extent)
    const conceptPeaks = useMemo(() => new Map(selectedConcepts.map(c => [c.name, d3.max(stackData || [], row => row[c.name] ?? 0) || 0])), [selectedConcepts, stackData])
    const splitBy = splitByPref === 'hierarchy' && hierarchies.length < 2 ? 'combined' : splitByPref
    // EXPANDED CARD: clicking a card in the hierarchy / concept view shows it as one full-size chart, like Combined
    // (same axes, hover, zoom and magnitude rows), until Back / Esc. expanded: { kind: 'hierarchy' | 'concept', from
    // (the split view it came from), root or key, name, code }. It closes when its concepts leave the set, the count
    // type changes or the split view changes (see the effect below).
    const [expanded, setExpanded] = useState(null)
    const expandedView = useMemo(() => {
        if (!expanded || countType !== 'record' || splitBy !== expanded.from) return null
        if (expanded.kind === 'hierarchy') {
            const h = hierarchies.find(h => h.root === expanded.root)
            return h ? { ...expanded, keys: h.keys } : null
        }
        return selectedConcepts.some(c => c.name === expanded.key) ? { ...expanded, keys: [expanded.key] } : null
    }, [expanded, countType, splitBy, hierarchies, selectedConcepts])
    useEffect(() => { if (expanded && !expandedView) setExpanded(null) }, [expanded, expandedView])
    // Esc goes back to the split view
    const isExpanded = !!expandedView
    useEffect(() => {
        if (!isExpanded) return
        const onKey = e => { if (e.key === 'Escape') setExpanded(null) }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [isExpanded])
    // one full-size chart: the Combined view, or an expanded card
    const singleChart = splitBy === 'combined' || !!expandedView
    // the concepts that chart plots (an expanded card: just its own)
    const plotConcepts = useMemo(() => {
        if (!expandedView) return selectedConcepts
        const keys = new Set(expandedView.keys)
        return selectedConcepts.filter(c => keys.has(c.name))
    }, [expandedView, selectedConcepts])
    // total line of the single chart: the whole set's, or the expanded hierarchy's own
    const chartLine = useMemo(() => expandedView?.kind === 'hierarchy' && rootLineFor ? rootLineFor([expandedView.root]) : rootLine,
        [expandedView, rootLineFor, rootLine])
    // magnitude groups for the current view: hierarchies by their stacked peak, otherwise concepts by their own peak
    const groupsHierarchies = splitBy === 'hierarchy' && !expandedView
    const magnitudeGroups = useMemo(() => {
        const items = groupsHierarchies
            ? hierarchies.map(h => ({ id: h.root, peak: h.peak }))
            : plotConcepts.map(c => ({ id: c.name, peak: conceptPeaks.get(c.name) || 0 }))
        return groupByMagnitude(items, groupsHierarchies ? HIERARCHY_MAGNITUDE_RATIO : MAGNITUDE_RATIO)
    }, [groupsHierarchies, hierarchies, plotConcepts, conceptPeaks])
    const magnitudeAvailable = magnitudeGroups.length > 1
    const magnitudeOn = magnitudePref && magnitudeAvailable
    // the total descendant line: the hierarchy view, and the single chart without magnitude rows (an expanded concept
    // card has no line of its own)
    const rootLineAllowed = expandedView
        ? expandedView.kind === 'hierarchy' && !magnitudeOn
        : splitBy === 'hierarchy' || (splitBy === 'combined' && !magnitudeOn)
    const lineOn = showRootLine && rootLineAllowed
    // rows of the single chart with magnitude rows on: one stacked chart per magnitude group
    const magnitudeRows = useMemo(() => {
        if (!singleChart || !magnitudeOn) return null
        const order = plotConcepts.map(c => c.name)
        return magnitudeGroups.map((g, i) => {
            const ids = new Set(g.items.map(d => d.id))
            return { id: 'mag-' + i, level: i, keys: order.filter(k => ids.has(k)), chip: peakRangeLabel(g.min, g.peak) }
        })
    }, [singleChart, magnitudeOn, magnitudeGroups, plotConcepts])
    // HIERARCHY VIEW: one card per root's hierarchy, in root order. Without magnitude rows every card shares one y-axis;
    // with them, each row of similar-sized hierarchies shares one y-axis on the rail at its left.
    // multiplesSize: the room the graph has (set by the record counts effect); card sizes follow from it.
    const [multiplesSize, setMultiplesSize] = useState(null)
    // bumped when the concept labels above the graph change height (they settle after the first draw) or the window
    // is resized, so the charts and card grids re-measure the room they have
    const [layoutTick, setLayoutTick] = useState(0)
    useEffect(() => {
        const el = document.getElementById('graph-labels')
        if (!el) return
        let frame = null
        let lastH = el.offsetHeight
        const observer = new ResizeObserver(() => {
            if (el.offsetHeight === lastH) return
            lastH = el.offsetHeight
            cancelAnimationFrame(frame)
            frame = requestAnimationFrame(() => setLayoutTick(t => t + 1))
        })
        observer.observe(el)
        // the window's height changes the room too
        const onResize = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => setLayoutTick(t => t + 1)) }
        window.addEventListener('resize', onResize)
        return () => { observer.disconnect(); window.removeEventListener('resize', onResize); cancelAnimationFrame(frame) }
    }, [])
    const hierarchyGrid = useMemo(() => {
        if (splitBy !== 'hierarchy' || expandedView || !multiplesSize) return null
        const order = selectedConcepts.map(c => c.name)
        const cardOf = h => {
            const info = getConceptInfo(h.root)
            const keySet = new Set(h.keys)
            return { id: 'hier-' + h.root, root: h.root, keys: order.filter(k => keySet.has(k)), name: info?.concept_name ?? String(h.root), code: info?.concept_code ?? '' }
        }
        const groups = magnitudeOn
            ? magnitudeGroups.map((g, i) => ({ id: 'hrow-' + i, level: i, chip: peakRangeLabel(g.min, g.peak), ids: new Set(g.items.map(d => d.id)) }))
            : [{ id: 'hrow-all', level: 0, chip: null, ids: null }]
        const usable = multiplesSize.w - SCROLLBAR_W - (magnitudeOn ? RAIL_W + GRID_GAP : 0)
        const cols = Math.max(1, Math.floor((usable + GRID_GAP) / (CARD_MIN_W + GRID_GAP)))
        const cardW = Math.floor((usable - (cols - 1) * GRID_GAP) / cols)
        const rows = groups.map(g => {
            const cards = hierarchies.filter(h => !g.ids || g.ids.has(h.root)).map(cardOf)
            return { ...g, cards, lines: Math.ceil(cards.length / cols) }
        }).filter(r => r.cards.length > 0)
        const totalLines = d3.sum(rows, r => r.lines)
        const cardH = Math.floor(Math.max(CARD_MIN_H, (multiplesSize.h - (totalLines - 1) * GRID_GAP) / Math.max(totalLines, 1)))
        return { rows, cols, cardW, cardH }
    }, [splitBy, expandedView, multiplesSize, magnitudeOn, magnitudeGroups, hierarchies, selectedConcepts])
    // CONCEPT VIEW: a column per hierarchy (root order), each concept its own card, 2+ cards across per column (as many as fit).
    // Bands run across the columns: one band without magnitude rows (one shared y-axis), otherwise one per magnitude
    // group of concepts (each with its own y-axis). A band is as tall as its fullest column, so rows line up.
    // With magnitude rows each band is instead a single line of cards (see MAGNITUDE SPLIT below).
    // Within a column, cards follow the Order by toggle (tree order or peak size).
    const conceptGrid = useMemo(() => {
        if (splitBy !== 'concept' || expandedView || !multiplesSize) return null
        const order = selectedConcepts.map(c => c.name)
        const info = k => getConceptInfo(k)
        const columns = hierarchies.map(hier => {
            const keySet = new Set(hier.keys)
            let keys = order.filter(k => keySet.has(k))
            if (stackOrder === 'size') keys = [...keys].sort((a, b) => (conceptPeaks.get(b) || 0) - (conceptPeaks.get(a) || 0))
            return { id: 'ccol-' + hier.root, root: hier.root, keys, name: info(hier.root)?.concept_name ?? String(hier.root), code: info(hier.root)?.concept_code ?? '' }
        })
        const allPeaks = selectedConcepts.map(c => conceptPeaks.get(c.name) || 0)
        const groups = magnitudeOn
            ? magnitudeGroups.map((g, i) => ({ id: 'cband-' + i, level: i, chip: peakRangeLabel(g.min, g.peak), ids: new Set(g.items.map(d => d.id)) }))
            : [{ id: 'cband-all', level: 1, chip: peakRangeLabel(d3.min(allPeaks) || 0, d3.max(allPeaks) || 0), ids: null }]
        let bands = groups.map(g => {
            const cells = new Map(columns.map(col => [col.id, col.keys.filter(k => !g.ids || g.ids.has(k)).map(k => ({
                id: 'c-' + col.root + '-' + k, key: k, keys: [k], isRoot: String(k) === String(col.root),
                name: info(k)?.concept_name ?? String(k), code: info(k)?.concept_code ?? '',
            }))]))
            return { ...g, cells }
        })
        const nCols = Math.max(columns.length, 1)
        const usable = multiplesSize.w - SCROLLBAR_W - RAIL_W - GRID_GAP
        // cards across per column: as many ~CONCEPT_CARD_TARGET_W cards as the column's share of the width fits,
        // at least 2 (fewer only when no column has that many concepts), at most the fullest column's count
        const perCol = (usable - (nCols - 1) * CONCEPT_COL_GAP) / nCols
        const maxCards = d3.max(columns, col => col.keys.length) || 1
        const across = Math.min(maxCards, Math.max(2, Math.floor((perCol + CONCEPT_CARD_GAP) / (CONCEPT_CARD_TARGET_W + CONCEPT_CARD_GAP))))
        bands.forEach(b => { b.lines = d3.max(columns, col => Math.ceil(b.cells.get(col.id).length / across)) || 0 })
        // a set of just two concepts: no width cap, so the two cards spread across the pane
        const maxW = selectedConcepts.length <= 2 ? Infinity : CONCEPT_CARD_MAX_W
        const cardW = Math.floor(Math.min(maxW, Math.max(CONCEPT_CARD_MIN_W,
            (usable - nCols * (across - 1) * CONCEPT_CARD_GAP - (nCols - 1) * CONCEPT_COL_GAP) / (across * nCols))))
        const colW = across * cardW + (across - 1) * CONCEPT_CARD_GAP
        columns.forEach(col => { col.across = across; col.w = colW })
        bands = bands.filter(b => b.lines > 0)
        // card height: the pane's height shared by the lines of cards in the layout without magnitude rows (one band
        // holding every concept), so the cards are the same size with the magnitude split on or off
        const offLines = d3.max(columns, col => Math.ceil(col.keys.length / across)) || 1
        const offAvail = multiplesSize.h - CONCEPT_HEADER_H - SCROLLBAR_W - (2 * BAND_PAD + BAND_CHIP_ROOM) - (offLines - 1) * GRID_GAP
        const cardH = Math.floor(Math.max(CARD_MIN_H, offAvail / offLines))
        // MAGNITUDE SPLIT: each band is one line of cards, hierarchy after hierarchy. A hierarchy's group is as wide as
        // its fullest band, so every group starts at the same x in every band (under its header); the grid scrolls
        // sideways when it's wider than the pane
        if (magnitudeOn) {
            bands.forEach(b => { b.lines = 1 })
            columns.forEach(col => {
                col.across = Math.max(1, d3.max(bands, b => b.cells.get(col.id).length) || 0)
                col.w = col.across * cardW + (col.across - 1) * CONCEPT_CARD_GAP
            })
        }
        const innerW = RAIL_W + GRID_GAP + d3.sum(columns, col => col.w) + (nCols - 1) * CONCEPT_COL_GAP
        return { columns, bands, cardW, cardH, innerW }
    }, [splitBy, expandedView, multiplesSize, magnitudeOn, magnitudeGroups, hierarchies, selectedConcepts, conceptPeaks, stackOrder])

    // ZOOM TO FIT (concept view): every concept as a small area chart. The hierarchies follow each other along a line
    // (a gap and the hierarchy's name above its first mini), wrapping as needed; with magnitude rows each band is laid
    // out the same way under its own pill. The minis get the largest size at which everything fits the pane.
    const [conceptFit, setConceptFit] = useState(false)
    useEffect(() => { if (splitBy !== 'concept') setConceptFit(false) }, [splitBy])
    // PIN (concept view): one concept drawn as a dark line over every other concept's chart, to compare against.
    // pinMode 'values': on each chart's own axis; 'shape': scaled so its peak matches the chart's own peak.
    // Cleared when the concept leaves the set or the view leaves Split by concept.
    const [pinnedKey, setPinnedKey] = useState(null)
    // the scale follows the magnitude split (values on one shared axis, shape across the rows' axes); the toggle
    // can still change it
    const [pinMode, setPinMode] = useState(magnitudeOn ? 'shape' : 'values')
    useEffect(() => { setPinMode(magnitudeOn ? 'shape' : 'values') }, [magnitudeOn])
    useEffect(() => {
        if (pinnedKey === null) return
        if (splitBy !== 'concept' || !selectedConcepts.some(c => c.name === pinnedKey)) setPinnedKey(null)
    }, [splitBy, selectedConcepts, pinnedKey])
    const togglePin = key => setPinnedKey(prev => prev === key ? null : key)
    const fitGrid = useMemo(() => {
        if (!conceptFit || !conceptGrid || !multiplesSize) return null
        const railW = magnitudeOn ? RAIL_W + GRID_GAP : 0
        const availW = multiplesSize.w - SCROLLBAR_W - railW
        const availH = multiplesSize.h - 2
        const layout = cw => {
            const ch = Math.round(cw * FIT_ASPECT)
            const cards = [], labels = [], bands = []
            let top = 0
            conceptGrid.bands.forEach((band, bi) => {
                if (bi > 0) top += FIT_BAND_GAP
                // place the band's minis on lines first; a line gets room for names only when a hierarchy starts on it
                const lines = [{ items: [], labels: [] }]
                let x = 0
                conceptGrid.columns.forEach(col => {
                    band.cells.get(col.id).forEach((card, i) => {
                        let gap = x === 0 ? 0 : i === 0 ? FIT_GROUP_GAP : FIT_CARD_GAP
                        let wrapped = false
                        if (x > 0 && x + gap + cw > availW) { lines.push({ items: [], labels: [] }); x = 0; gap = 0; wrapped = true }
                        const line = lines[lines.length - 1]
                        const cx = x + gap
                        // the hierarchy's name over its first mini, and again where it carries on onto a new line
                        if (i === 0 || wrapped) line.labels.push({ id: band.id + '-' + col.id + '-' + (lines.length - 1), text: col.name, title: `${col.name} ${col.code}`, x: cx })
                        line.items.push({ ...card, x: cx })
                        x = cx + cw
                    })
                })
                const bandTop = top
                lines.forEach((line, li) => {
                    if (li > 0) top += FIT_LINE_GAP
                    const labelH = line.labels.length ? FIT_LABEL_H : 0
                    line.labels.forEach(l => labels.push({ ...l, y: top, line: band.id + ':' + li }))
                    line.items.forEach(card => cards.push({ ...card, y: top + labelH }))
                    top += labelH + ch
                })
                bands.push({ id: band.id, level: band.level, chip: band.chip, top: bandTop, h: top - bandTop })
            })
            return { cw, ch, cards, labels, bands, h: top }
        }
        let best = null
        for (let cw = FIT_MAX_W; cw >= FIT_MIN_W; cw -= 2) {
            best = layout(cw)
            if (best.h <= availH) break
        }
        // each hierarchy name runs up to the next one on its line (or the pane's edge)
        best.labels.forEach(l => {
            const next = best.labels.filter(o => o.line === l.line && o.x > l.x).map(o => o.x)
            // without magnitude rows the shared range sits at the top right: the first line's names stop short of it
            const end = next.length ? Math.min(...next) : availW - (!magnitudeOn && l.y === 0 ? FIT_RANGE_W : 0)
            l.w = end - l.x - 6
        })
        return { ...best, railW, innerW: railW + availW }
    }, [conceptFit, conceptGrid, multiplesSize, magnitudeOn])
    // Split by toggle: put its slider under the selected option
    const splitOptions = [
        { id: 'combined', label: 'Combined' },
        ...(hierarchies.length >= 2 ? [{ id: 'hierarchy', label: 'Hierarchy' }] : []),
        { id: 'concept', label: 'Concept' },
    ]
    useLayoutEffect(() => {
        const place = () => moveSlider(Math.max(0, splitOptions.findIndex(o => o.id === splitBy)), 100, 'split')
        place()
        const el = document.getElementById('split-toggle')
        if (!el) return
        const observer = new ResizeObserver(place)
        observer.observe(el)
        return () => observer.disconnect()
    }, [splitBy, countType, hierarchies.length >= 2])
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
    // selecting every age band: the bands show all selected for a moment, then fade to the 'no filter' state
    const ALL_AGES_HOLD = 700, ALL_AGES_FADE = 450
    const allAgesTimer = useRef(null)
    const [ageFading, setAgeFading] = useState(false)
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

        const sortedData = upsetGroups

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
            const info = getConceptInfo(parseInt(concept.replace(/\D/g, "")))
            const code = info.concept_code
            const conceptName = info.concept_name
            const name = parseInt(concept.replace(/\D/g, ""))
            const node = fullTree.allNodes.find(n => n.name === name)
            return { concept, name, code, conceptName, node, individual, intersection, total: individual + intersection }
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
        // labels: the concept names, as wide as the longest one up to UPSET_LABEL_MAX (longer names end in '…')
        const UPSET_LABEL_MAX = 130
        const labelTextWidth = Math.min(d3.max(setTotals.map(d => measureTextWidth(d.conceptName))), UPSET_LABEL_MAX)
        const labelWidth = labelTextWidth + 10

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
                    conceptName: d.conceptName,
                    node: d.node,
                    type: 'individual',
                    x: setWidth - individualWidth,
                    width: individualWidth,
                    counts: d.individual 
                },
                {
                    concept: d.concept,
                    conceptName: d.conceptName,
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
                if (d.type === 'individual') showUpsetTooltip('enter',e,d.counts,'Individual counts',d.conceptName)
                else showUpsetTooltip('enter',e,d.counts,'Intersection counts',d.conceptName)
            })
            .on('mouseout',(e,d)=>{
                showUpsetTooltip('leave')
            })

        d3.select('#sets-layer').selectAll('.set-label')
            .data(setTotals, d => d.concept)
            .join('text')
            .classed('set-label btn', true)
            .attr('x', setWidth + labelWidth)
            .attr('y', d => setYScale(d.concept) + setYScale.bandwidth() / 2)
            .attr('text-anchor', 'end')
            .attr('dominant-baseline', 'middle')
            .attr('font-weight',500)
            .attr('fill','#565867')
            .text(d => d.conceptName)
            // too long: cut the name and end it with '…'
            .each(function (d) {
                const el = this
                if (el.getComputedTextLength() <= labelTextWidth) return
                let lo = 0, hi = d.conceptName.length
                while (lo < hi) {
                    const mid = Math.ceil((lo + hi) / 2)
                    el.textContent = d.conceptName.slice(0, mid).trimEnd() + '…'
                    if (el.getComputedTextLength() <= labelTextWidth) lo = mid
                    else hi = mid - 1
                }
                el.textContent = d.conceptName.slice(0, lo).trimEnd() + '…'
            })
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
    // drawing helpers shared by the single record counts chart and the small multiples:
    // stacked areas, the total line, and the stack itself. svgSelector: the svg whose <defs> hold the hatch patterns.
    function chartDrawers(rollup, scaleX, svgSelector = '#graph') {
        const areaFill = d => {
            if (getConceptInfo(d.key)) {
                if (!getConceptInfo(d.key).standard_concept || (relationship === 'mappings' && selectedConceptMap.get(d.key)?.leaf)) {
                    return createLinePattern(d.key, colorList[d.key], svgSelector)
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
        // keys: the concepts stacked under this line, so the gap between their top and the line can be filled
        function updateRootLine(container, lineData, sy, clipUrl, keys) {
            const line = d3.line().x(d => scaleX(d[0])).y(d => sy(d[1]))
            // top of the stack in each year (straight between the years the stack has, like the areas)
            const stackTops = rollup.map(row => [row.year, d3.sum(keys, k => row[k] ?? 0)]).sort((a, b) => a[0] - b[0])
            const bisectYear = d3.bisector(d => d[0]).left
            const stackTopAt = year => {
                if (stackTops.length === 0) return 0
                const i = bisectYear(stackTops, year)
                if (i < stackTops.length && stackTops[i][0] === year) return stackTops[i][1]
                if (i === 0 || i === stackTops.length) return 0
                const [x0, y0] = stackTops[i - 1], [x1, y1] = stackTops[i]
                return y0 + (y1 - y0) * (year - x0) / (x1 - x0)
            }
            // gap between the stacked areas and the line (concepts that aren't shown), in the unselected-concept grey
            const gap = d3.area()
                .x(d => scaleX(d[0]))
                .y0(d => sy(Math.min(stackTopAt(d[0]), d[1])))
                .y1(d => sy(d[1]))
            const lines = container.selectAll(".lines").data([lineData])
            const linesEnter = lines.enter()
                .append("g")
                .classed("lines", true)
                .raise()
            linesEnter.append("path")
                .classed("line-gap", true)
                .style("fill", "#f2f2f4")
                .style("pointer-events", "none")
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
                .append("title")
                .text("Total descendant record counts of concept set")
            const merged = lines.merge(linesEnter).attr("clip-path", clipUrl)
            merged.select(".line-gap").transition().attr("d", gap)
            merged.select(".line-path-graph").transition().attr("d", line)
            merged.select(".line-path-graph-background").transition().attr("d", line)
            lines.exit().remove()
        }
        const stackFor = keys => d3.stack()
            .keys(keys)
            .order(stackOrder === 'size' ? d3.stackOrderDescending : d3.stackOrderNone)
            .value((d, key) => d[key] ?? 0)
            (rollup)
        return { updateStack, updateRootLine, stackFor }
    }
    function drawGraph(rollup, scaleX, scaleY, panels = null, width = 0, height = 0, ticks = null) {
        d3.select('#graph-plot').remove()
        d3.select('#graph').selectAll('g.plot-value-labels').remove()
        const { updateStack, updateRootLine, stackFor } = chartDrawers(rollup, scaleX)

        // header strip above a chart: the range of its concepts' peaks in the chip ("3.2k–30k"), then the number of concepts
        function drawStrip(container, chip, level, nConcepts) {
            const strip = container.selectAll('g.graph-strip').data([null]).join(enter => {
                const g = enter.append('g').attr('class', 'graph-strip')
                g.append('rect').attr('class', 'strip-chip').attr('rx', 8).attr('ry', 8)
                g.append('text').attr('class', 'strip-chip-text')
                g.append('text').attr('class', 'strip-info num')
                return g
            }).attr('transform', `translate(0,${-STRIP_H + 5})`)
            const levelClass = 'level-' + Math.min(level, 3)
            const chipText = strip.select('.strip-chip-text').attr('class', 'strip-chip-text ' + levelClass)
                .attr('x', 8).attr('y', 11).text(chip)
            const textW = chipText.node().getComputedTextLength()
            strip.select('.strip-chip').attr('class', 'strip-chip ' + levelClass).attr('width', textW + 16).attr('height', 16)
            strip.select('.strip-info').attr('x', textW + 24).attr('y', 11)
                .text(`${nConcepts} concept${nConcepts === 1 ? '' : 's'}`)
        }

        if (!panels) {
            // ONE CHART
            d3.select('#graph').selectAll('g.graph-panels').remove()
            const keys = plotConcepts.map(c => c.name)
            updateStack(d3.select("#graph-stack"), stackFor(keys), scaleY, "url(#clip)")
            if (lineOn) updateRootLine(d3.select("#graph-line"), chartLine, scaleY, "url(#clip)", keys)
            else d3.select('#graph-line').selectAll('.lines').remove()
            d3.select('#graph').selectAll('g.graph-top-strip').remove()
            // an expanded concept: the pinned concept over it too
            const pinHost = d3.select('#graph').selectAll('g.graph-pin').data(expandedView?.kind === 'concept' ? [null] : []).join('g').attr('class', 'graph-pin')
            if (expandedView?.kind === 'concept') drawPinLine(pinHost, { rollup, scaleX, sy: scaleY, ownKey: expandedView.key })
        } else {
            d3.select('#graph').selectAll('g.graph-pin').remove()
            // MAGNITUDE ROWS: one chart per group of similar-sized concepts, stacked vertically, each with its own y-axis
            d3.select('#graph').selectAll('g.graph-top-strip').remove()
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
                    g.append('g').attr('class', 'axis axis-grid num panel-x')
                    g.append('line').attr('class', 'panel-base')
                    g.append('g').attr('class', 'panel-stack')
                    return g
                })
                .attr('transform', p => `translate(0,${p.y})`)
            panelSel.each(function (p) {
                const g = d3.select(this)
                const yTicks = yTickCount(p.h)
                const sy = d3.scaleLinear().domain([0, p.maxY || 1]).nice(yTicks).range([p.h, 0])
                const clipUrl = `url(#clip-${p.id})`
                g.select('clipPath rect').attr('width', width).attr('height', p.h)
                g.select('.panel-grid').call(d3.axisLeft(sy).tickSize(-width).tickFormat('').ticks(yTicks).tickSizeOuter(0))
                g.select('.panel-y').call(d3.axisLeft(sy).ticks(yTicks).tickSizeOuter(0).tickFormat(d3.format('~s')))
                // every row but the last gets its own x-axis (the last row sits on the shared one)
                const xAxis = g.select('.panel-x').attr('transform', `translate(0,${p.h})`)
                if (p.last) xAxis.selectAll('*').remove()
                else xAxis.call(d3.axisBottom(scaleX).tickSize(5).ticks(ticks ? ticks.two : 10).tickFormat(d3.format('d')).tickSizeOuter(0).tickPadding(6))
                g.select('.panel-base').attr('x1', 0).attr('x2', width).attr('y1', p.h).attr('y2', p.h)
                drawStrip(g, p.chip, p.level, p.keys.length)
                updateStack(g.select('.panel-stack'), stackFor(p.keys), sy, clipUrl)
            })
        }
        // annotation lines run beneath everything, so the strip chips sit on top of them
        d3.select('#graph').selectAll('g.annotation').lower()
        d3.select("#graph-viz").raise()
    }
    // SMALL MULTIPLES (hierarchy view): draw every card's chart, and the row y-axes on the rail with magnitude rows.
    // The cards themselves (and their sizes) are rendered by React from hierarchyGrid.
    function drawHierarchyGrid() {
        const grid = hierarchyGrid
        if (!grid || !extent || !stackData) return
        const rollup = stackData
        const svgW = grid.cardW - 2, svgH = grid.cardH - CARD_HEADER_H - 2     // inside the card's 1px border
        const m = { ...CARD_MARGIN, left: magnitudeOn ? 16 : 36 }   // room for the first year label / the card's own y-axis
        const w = Math.max(10, svgW - m.left - m.right), h = Math.max(10, svgH - m.top - m.bottom)
        const yTicks = yTickCount(h)
        const scaleX = d3.scaleLinear().domain(extent).range([0, w])
        const inExtent = year => year >= extent[0] && year <= extent[1]
        const visible = rollup.filter(row => inExtent(row.year))
        const stackMax = keys => d3.max(visible, row => d3.sum(keys, k => row[k] ?? 0)) || 0
        // total line: each card's own hierarchy (descendants shared with another root counted once)
        const lines = new Map()
        if (lineOn && rootLineFor) grid.rows.forEach(r => r.cards.forEach(c => lines.set(c.id, rootLineFor([c.root]))))
        const lineMax = c => lineOn ? (d3.max((lines.get(c.id) || []).filter(d => inExtent(d[0])), d => d[1]) || 0) : 0
        const allCards = grid.rows.flatMap(r => r.cards)
        const sharedMax = d3.max(allCards, c => Math.max(stackMax(c.keys), lineMax(c))) || 1
        const xTicks = Math.max(1, Math.min(extent[1] - extent[0], Math.round(w / 70)))   // never more ticks than years (no half years)
        const annotationData = cardAnnotationData(inExtent)

        grid.rows.forEach((row, ri) => {
            const max = magnitudeOn ? (d3.max(row.cards, c => Math.max(stackMax(c.keys), lineMax(c))) || 1) : sharedMax
            const sy = d3.scaleLinear().domain([0, max]).nice(yTicks).range([h, 0])
            // magnitude rows: one y-axis per line of cards, on the rail
            if (magnitudeOn) {
                const rail = d3.select('#rail-' + row.id)
                rail.selectAll('g.rail-axis').data(d3.range(row.lines)).join('g')
                    .attr('class', 'rail-axis axis num')
                    .attr('transform', i => `translate(${RAIL_W - 4},${i * (grid.cardH + GRID_GAP) + 1 + CARD_HEADER_H + m.top})`)
                    .call(g => g.each(function () { d3.select(this).call(d3.axisLeft(sy).ticks(yTicks).tickSizeOuter(0).tickFormat(d3.format('~s'))) }))
            }
            row.cards.forEach((card, ci) => drawCardChart(card, {
                rollup, scaleX, sy, w, h, m, yTicks, xTicks, xFormat: d3.format('d'), ownYAxis: !magnitudeOn,
                line: lineOn ? (lines.get(card.id) || []) : null, annotationData,
                onHover: year => highlightCard(year === null ? null : card.id),
                showIcons: ri === 0 && ci < grid.cols,      // annotation icons on the top line of cards only
            }))
        })
        highlightCard(null)
    }
    // annotations in the visible years, one entry per year ({ year, events }), for the cards
    function cardAnnotationData(inExtent) {
        return Array.from(d3.group(annotations.filter(a => inExtent(a.year)), d => d.year), ([year, events]) => ({ year, events }))
    }
    const CARD_ICON_SIZE = 11
    // PIN overlay: the pinned concept's line in a chart of another concept (ownKey). 'values': on the chart's axis,
    // held at its top where it's bigger, with a dashed mark along the top edge there; 'shape': its peak in the visible
    // years scaled to the chart's own peak (or the axis top when the chart is empty)
    function drawPinLine(container, { rollup, scaleX, sy, ownKey, mini = false }) {
        const g = container.selectAll('g.pin-overlay').data([null]).join('g').attr('class', 'pin-overlay').style('pointer-events', 'none')
        const show = pinnedKey !== null && ownKey !== pinnedKey && extent
        const inExtent = year => year >= extent[0] && year <= extent[1]
        const rows = show ? rollup.filter(r => inExtent(r.year)).sort((a, b) => a.year - b.year) : []
        const top = sy.domain()[1]
        let k = 1
        if (show && pinMode === 'shape') {
            const pinPeak = d3.max(rows, r => r[pinnedKey] ?? 0) || 0
            const ownPeak = d3.max(rows, r => r[ownKey] ?? 0) || 0
            k = pinPeak > 0 ? (ownPeak > 0 ? ownPeak : top) / pinPeak : 0
        }
        const pts = rows.map(r => [r.year, (r[pinnedKey] ?? 0) * k])
        const line = d3.line().x(d => scaleX(d[0])).y(d => sy(Math.min(d[1], top)))
        g.selectAll('path.pin-line').data(show ? [pts] : []).join('path').attr('class', 'pin-line')
            .attr('stroke-width', mini ? 1 : 1.5).attr('d', line)
        const cut = d3.line().defined(d => d[1] > top).x(d => scaleX(d[0])).y(() => sy(top) + 1)
        g.selectAll('path.pin-cut').data(show && pinMode === 'values' && pts.some(d => d[1] > top) ? [pts] : []).join('path')
            .attr('class', 'pin-cut').attr('d', cut)
        g.raise()
    }
    const CARD_ICON_MIN_W = 200    // plot width below which cards leave out the annotation icons
    // one small multiple: card.id names its svg (#card-svg-<id>) and clip path; card.keys are the concepts it stacks.
    // ownYAxis: draw the y-axis inside the card (otherwise it's on the rail); line: total line data, or null for none;
    // showIcons: annotation icons at the top of the dashed lines (the tooltip itself follows the ruler on every card)
    // minimal (concept view): no grid lines, x-axis ticks without labels, no annotation icons (the dashed lines stay),
    // no year on the ruler and no area tooltips; hovering reports the year to onHover instead (see the readout)
    // mini (zoom to fit): just the area and its base line; the hover ruler is a solid line with a dot on the value
    function drawCardChart(card, { rollup, scaleX, sy, w, h, m, yTicks, xTicks, xTickValues, xFormat, ownYAxis, line, annotationData, showIcons, minimal = false, mini = false, onHover = null }) {
        if (w < CARD_ICON_MIN_W || minimal) showIcons = false     // narrow cards: icons would crowd; the ruler still opens the tooltip
        const svgSel = '#card-svg-' + card.id
        const svg = d3.select(svgSel)
        if (svg.empty()) return
        const { updateStack, updateRootLine, stackFor } = chartDrawers(rollup, scaleX, svgSel)
        const plot = svg.selectAll('g.card-plot').data([null]).join(enter => {
            const g = enter.append('g').attr('class', 'card-plot')
            g.append('clipPath').attr('id', 'clip-' + card.id).append('rect')
            g.append('g').attr('class', 'card-annotations')
            g.append('g').attr('class', 'card-annotation-icons')
            g.append('g').attr('class', 'axis-grid card-grid')
            g.append('g').attr('class', 'axis num card-y')
            g.append('g').attr('class', 'axis axis-grid num card-x')
            g.append('line').attr('class', 'panel-base')
            g.append('g').attr('class', 'card-stack')
            g.append('g').attr('class', 'card-line')
            const ruler = g.append('g').attr('class', 'card-ruler').style('display', 'none').style('pointer-events', 'none')
            ruler.append('line').attr('class', 'ruler-line').attr('stroke', '#a0a0b6').attr('stroke-width', 1).attr('stroke-dasharray', '3,3')
            ruler.append('text').attr('class', 'ruler-label').attr('text-anchor', 'middle').attr('font-size', '10px').attr('fill', '#565867')
            g.append('rect').attr('class', 'card-hit').attr('fill', 'transparent')
            return g
        }).attr('transform', `translate(${m.left},${m.top})`)
        // mini: a solid ruler with a dot on this concept's value in the ruler's year (placed by attachCardInteractions)
        const rulerSel = plot.select('.card-ruler')
        rulerSel.select('.ruler-line').attr('stroke', mini ? '#cfc8ea' : '#a0a0b6').attr('stroke-dasharray', mini ? null : '3,3')
        rulerSel.selectAll('.ruler-dot').data(mini ? [null] : []).join('circle').attr('class', 'ruler-dot').attr('r', 2.6)
        const valueAt = year => rollup.find(r => r.year === year)?.[card.key] ?? 0
        rulerSel.each(function () { this.__dotY = mini ? year => sy(valueAt(year)) : null })   // (not .property: d3 would call the function)
        const clipUrl = `url(#clip-${card.id})`
        plot.select('clipPath rect').attr('width', w).attr('height', h + 1)
        if (minimal) plot.select('.card-grid').selectAll('*').remove()
        else plot.select('.card-grid').call(d3.axisLeft(sy).tickSize(-w).tickFormat('').ticks(yTicks).tickSizeOuter(0))
        if (!ownYAxis) plot.select('.card-y').selectAll('*').remove()
        else plot.select('.card-y').call(d3.axisLeft(sy).ticks(yTicks).tickSizeOuter(0).tickFormat(d3.format('~s')))
        const xAxis = minimal
            ? d3.axisBottom(scaleX).tickSize(3).tickValues(xTickValues).tickFormat('').tickSizeOuter(0)
            : d3.axisBottom(scaleX).tickSize(4).ticks(xTicks).tickFormat(xFormat).tickSizeOuter(0).tickPadding(5)
        if (mini) plot.select('.card-x').selectAll('*').remove()
        else plot.select('.card-x').attr('transform', `translate(0,${h})`).call(xAxis)
        plot.select('.card-x .domain').style('display', minimal ? 'none' : null)     // the base line is drawn by .panel-base
        plot.select('.panel-base').attr('x1', 0).attr('x2', w).attr('y1', h).attr('y2', h)
        plot.select('.card-annotations').selectAll('line').data(annotationData, d => d.year).join('line')
            .attr('x1', d => scaleX(d.year)).attr('x2', d => scaleX(d.year)).attr('y1', showIcons ? CARD_ICON_SIZE : 0).attr('y2', h)
            .attr('stroke', '#a0a0b6').attr('stroke-width', 1).attr('stroke-dasharray', '3,3')
        plot.select('.card-annotation-icons').selectAll('g.card-annotation-icon').data(showIcons ? annotationData : [], d => d.year)
            .join(enter => {
                const g = enter.append('g').attr('class', 'card-annotation-icon').style('pointer-events', 'none')
                g.append('circle').attr('cx', 0).attr('cy', CARD_ICON_SIZE / 2).attr('r', CARD_ICON_SIZE * 0.4).attr('fill', 'white')
                g.append(() => createInfoIconNode())
                    .attr('x', -CARD_ICON_SIZE / 2).attr('y', 0).attr('width', CARD_ICON_SIZE).attr('height', CARD_ICON_SIZE)
                    .style('color', '#565867')
                return g
            })
            .attr('transform', d => `translate(${scaleX(d.year)},0)`)
        updateStack(plot.select('.card-stack'), stackFor(card.keys), sy, clipUrl)
        if (line) updateRootLine(plot.select('.card-line'), line, sy, clipUrl, card.keys)
        else plot.select('.card-line').selectAll('.lines').remove()
        if (card.key !== undefined) drawPinLine(plot, { rollup, scaleX, sy, ownKey: card.key, mini })
        plot.select('.card-ruler .ruler-line').attr('y1', 0).attr('y2', h)
        // the year sits just right of the ruler line, clear of the annotation icons centred on it
        plot.select('.card-ruler .ruler-label').attr('x', 8).attr('y', 9).attr('text-anchor', 'start')
        plot.select('.card-ruler').raise()
        // the hit area sits under the areas so their hover tooltips still work; the svg handles ruler + zoom
        plot.select('.card-hit').attr('width', w).attr('height', h).lower()
        plot.select('.card-annotations').lower()
        plot.select('.card-annotation-icons').raise()
        // minimal cards: the areas don't take the pointer (no tooltips), so the whole card handles hover / click / zoom
        plot.select('.card-stack').style('pointer-events', minimal ? 'none' : null)
        attachCardInteractions(svg, plot, scaleX, w, h, m, annotationData, () => expandCard(card), onHover, minimal)
    }
    // open a card as one full-size chart (see expanded)
    function expandCard(card) {
        d3.selectAll('.card-ruler').style('display', 'none')
        annotationYearRef.current = null
        showAnnotationTooltip('leave')
        setExpanded(card.key !== undefined
            ? { kind: 'concept', from: 'concept', key: card.key, name: card.name, code: card.code }
            : { kind: 'hierarchy', from: 'hierarchy', root: card.root, name: card.name, code: card.code })
    }
    // SMALL MULTIPLES (concept view): one single-area card per concept; the y-axes sit on each band's rail, one per
    // line of cards. The cards (and their sizes) are rendered by React from conceptGrid.
    function drawConceptGrid() {
        const grid = conceptGrid
        if (!grid || !extent || !stackData) return
        const rollup = stackData
        const svgW = grid.cardW - 2, svgH = grid.cardH - CONCEPT_CARD_HEADER_H - 2     // inside the card's 1px border, under its header
        const m = CONCEPT_CARD_MARGIN
        const w = Math.max(10, svgW - m.left - m.right), h = Math.max(10, svgH - m.top - m.bottom)
        const yTicks = yTickCount(h)
        // x ticks (no labels): every decade over long ranges, closer when zoomed in, never more than one a year
        // and never closer than ~8px
        const span = extent[1] - extent[0]
        const minStep = span >= 20 ? 10 : span >= 10 ? 5 : span >= 4 ? 2 : 1
        const step = [1, 2, 5, 10, 20, 50].find(st => st >= minStep && w / (span / st) >= 8) || 50
        const xTickValues = d3.range(Math.ceil(extent[0] / step) * step, extent[1] + 1, step)
        const scaleX = d3.scaleLinear().domain(extent).range([0, w])
        const inExtent = year => year >= extent[0] && year <= extent[1]
        const visible = rollup.filter(row => inExtent(row.year))
        const conceptMax = k => d3.max(visible, row => row[k] ?? 0) || 0
        const bandKeys = band => grid.columns.flatMap(col => band.cells.get(col.id).map(c => c.key))
        const sharedMax = d3.max(grid.bands.flatMap(bandKeys), conceptMax) || 1
        const annotationData = cardAnnotationData(inExtent)

        grid.bands.forEach(band => {
            const max = magnitudeOn ? (d3.max(bandKeys(band), conceptMax) || 1) : sharedMax
            const sy = d3.scaleLinear().domain([0, max]).nice(yTicks).range([h, 0])
            d3.select('#rail-' + band.id).selectAll('g.rail-axis').data(d3.range(band.lines)).join('g')
                .attr('class', 'rail-axis axis num')
                .attr('transform', i => `translate(${RAIL_W - 4},${BAND_PAD + i * (grid.cardH + GRID_GAP) + 1 + CONCEPT_CARD_HEADER_H + m.top})`)
                .call(g => g.each(function () { d3.select(this).call(d3.axisLeft(sy).ticks(yTicks).tickSizeOuter(0).tickFormat(d3.format('~s'))) }))
            grid.columns.forEach(col => band.cells.get(col.id).forEach(card => drawCardChart(card, {
                rollup, scaleX, sy, w, h, m, yTicks, xTickValues, ownYAxis: false, line: null, annotationData,
                minimal: true, onHover: year => {
                    setConceptReadout(year === null ? null : card, year, rollup)
                    highlightCard(year === null ? null : card.id)
                },
            })))
        })
        setConceptReadout(null)
        highlightCard(null)
    }
    // ZOOM TO FIT: draw the minis (laid out by fitGrid); one y-axis per band (magnitude rows) or for the whole set,
    // its range shown under the band's pill
    function drawFitGrid() {
        const grid = fitGrid
        if (!grid || !extent || !stackData) return
        const rollup = stackData
        const m = { top: 4, right: 1, bottom: 1, left: 1 }
        const w = Math.max(10, grid.cw - 2 - m.left - m.right), h = Math.max(8, grid.ch - 2 - m.top - m.bottom)
        const scaleX = d3.scaleLinear().domain(extent).range([0, w])
        const inExtent = year => year >= extent[0] && year <= extent[1]
        const visible = rollup.filter(row => inExtent(row.year))
        const conceptMax = k => d3.max(visible, row => row[k] ?? 0) || 0
        const bandKeys = band => conceptGrid.columns.flatMap(col => band.cells.get(col.id).map(c => c.key))
        const sharedMax = d3.max(conceptGrid.bands.flatMap(bandKeys), conceptMax) || 1
        conceptGrid.bands.forEach(band => {
            const sy = d3.scaleLinear().domain([0, magnitudeOn ? (d3.max(bandKeys(band), conceptMax) || 1) : sharedMax]).nice(3).range([h, 0])
            d3.select('#fit-range-' + band.id).text('0–' + d3.format('~s')(sy.domain()[1]))
            conceptGrid.columns.forEach(col => band.cells.get(col.id).forEach(card => drawCardChart(card, {
                rollup, scaleX, sy, w, h, m, yTicks: 3, xTickValues: [], ownYAxis: false, line: null, annotationData: [],
                minimal: true, mini: true, onHover: year => {
                    setConceptReadout(year === null ? null : card, year, rollup)
                    highlightCard(year === null ? null : card.id)
                },
            })))
        })
        setConceptReadout(null)
        highlightCard(null)
    }
    // hierarchy / concept view: while a card is hovered, the other cards' areas (and total lines) fade
    // (CSS: #graph-multiples.hovering)
    function highlightCard(id) {
        d3.select('#graph-multiples').classed('hovering', id !== null)
        d3.selectAll('#graph-multiples .graph-card.active').classed('active', false)
        if (id !== null) d3.select(document.getElementById('card-svg-' + id)?.parentNode).classed('active', true)
    }
    // concept view: the hovered card's name and code, and its count in the ruler's year, on the line under the controls
    // (filled here, not by React, so hovering doesn't re-render the grid)
    function setConceptReadout(card, year = null, rollup = null) {
        const el = d3.select('#cg-readout')
        if (el.empty()) return
        el.selectAll('*').remove()
        if (!card) {
            el.append('span').attr('class', 'cg-readout-hint').text('Hover a graph for its name')
            return
        }
        el.append('span').attr('class', 'graph-card-name').text(card.name)
        el.append('span').attr('class', 'graph-card-code num').text(card.code)
        if (year !== null && rollup) {
            const row = rollup.find(r => r.year === year)
            el.append('span').attr('class', 'cg-readout-value num').text(`${year}: ${d3.format(",")(row?.[card.key] ?? 0)}`)
            if (pinnedKey !== null && card.key !== pinnedKey) {
                el.append('span').attr('class', 'cg-readout-pin').text(getConceptInfo(pinnedKey)?.concept_name ?? String(pinnedKey))
                el.append('span').attr('class', 'cg-readout-value num').text(d3.format(",")(row?.[pinnedKey] ?? 0))
            }
        }
    }
    // ruler synced across every card, and drag-to-zoom / double-click reset from any card
    function attachCardInteractions(svg, plot, scaleX, w, h, m, annotationData = [], onExpand = null, onHover = null, minimal = false) {
        const plotX = e => Math.max(0, Math.min(w, d3.pointer(e, plot.node())[0]))
        const yearAt = x => Math.max(extent[0], Math.min(extent[1], Math.round(scaleX.invert(x))))
        // the annotation tooltip opens when the ruler is on an annotation year, next to the hovered card's ruler
        const showAnnotation = year => {
            if (annotationYearRef.current === year) return
            annotationYearRef.current = year
            const a = year === null ? null : annotationData.find(d => d.year === year)
            if (!a) { showAnnotationTooltip('leave'); return }
            const rect = plot.select('.card-ruler .ruler-line').node().getBoundingClientRect()
            showAnnotationTooltip('enter', { x: rect.right + 4, y: rect.top + 14 }, a.year, a.events)   // below the ruler's year label
        }
        const showRuler = year => {
            d3.selectAll('.card-ruler').style('display', null).attr('transform', `translate(${scaleX(year)},0)`)
            // minis: each one's dot on its own value in that year
            d3.selectAll('.card-ruler').each(function () { if (typeof this.__dotY === 'function') d3.select(this).select('.ruler-dot').attr('cy', this.__dotY(year)) })
            d3.selectAll('.card-ruler .ruler-label').text('')
            if (!minimal) plot.select('.card-ruler .ruler-label').text(year)    // the year only on the card under the pointer
            showAnnotation(year)
            if (onHover) onHover(year)
        }
        const hideRulers = () => {
            d3.selectAll('.card-ruler').style('display', 'none')
            showAnnotation(null)
            if (onHover) onHover(null)
        }
        let start = null
        let downAt = null      // where the press started (client x), to tell a click from a drag
        const finish = e => {
            if (start === null) return
            const end = plotX(e)
            const y1 = yearAt(Math.min(start, end)), y2 = yearAt(Math.max(start, end))
            plot.select('.card-zoom').remove()
            start = null
            d3.select(window).on('mouseup.cardzoom', null)
            if (y1 !== y2) {
                setYearSelection([y1, y2])
                setZoomed(true)
            }
        }
        svg.on('mousemove.ruler', e => {
            const x = plotX(e)
            if (start !== null) {
                plot.select('.card-zoom').attr('x', Math.min(start, x)).attr('width', Math.abs(x - start))
                hideRulers()
                return
            }
            showRuler(yearAt(x))
        })
        .on('mouseleave.ruler', hideRulers)
        .on('mousedown', e => {
            downAt = e.clientX
            start = plotX(e)
            plot.select('.card-zoom').remove()
            plot.append('rect').attr('class', 'card-zoom').style('pointer-events', 'none')
                .attr('x', start).attr('y', 0).attr('width', 1).attr('height', h)
            d3.select(window).on('mouseup.cardzoom', finish)
        })
        // a click (no drag) opens the card full size; double-click resets the zoom only on the single chart
        .on('click', e => {
            const moved = downAt === null || Math.abs(e.clientX - downAt) > 3
            downAt = null
            if (!moved && onExpand) onExpand()
        })
        .on('dblclick', null)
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
    function showUpsetTooltip(mode,event=null,value=null,name=null,conceptName=null) {
        if (mode === 'enter') {
            // the concept's name above the count type (cut with '…' by CSS when long)
            d3.select('#upset-concept').text(conceptName ?? '').style('display', conceptName ? null : 'none')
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

        // :scope > …: the chart's own axes, not the ones inside the magnitude rows (which come first in the svg)
        graph.select(":scope > .axis-grid").call(yAxisGrid);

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

        graph.select(":scope > .x")
            .attr("transform", `translate(0,${height})`)
            .call(xAxis);

        graph.select(":scope > .y")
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
        // record counts: the y-axis covers the visible years only, so it rescales when zooming
        const inExtent = year => year >= extent[0] && year <= extent[1]
        const visibleRows = type === 'graph' ? rollup.filter(row => inExtent(row.year)) : rollup
        if (type === 'graph') {
            // x and y scales
            const plotKeys = plotConcepts.map(c => c.name)
            let maxRollup = d3.max(visibleRows, row => d3.sum(plotKeys, k => row[k] ?? 0))
            let maxRootLine = d3.max(chartLine.filter(d => inExtent(d[0])), d => d[1])
            maxY = visibleRows.length > 0 ? lineOn ? Math.max(maxRollup || 0, maxRootLine || 0) : maxRollup : maxRootLine
            // an expanded concept with a pin in values mode: the axis takes in the pinned line too
            if (expandedView?.kind === 'concept' && pinnedKey !== null && pinnedKey !== expandedView.key && pinMode === 'values')
                maxY = Math.max(maxY || 0, d3.max(visibleRows, row => row[pinnedKey] ?? 0) || 0)
        }
        if (type === 'plot') {
            const values = rollup.map(d => d.person_counts / d.observed_persons_counts)
            maxY = d3.max(values)
        }
        let scaleX = d3.scaleLinear().domain(extent).range([0, width])
        // record counts: the axis tops out at a nice-rounded value (the single chart has no header strip)
        let scaleY = type === 'graph'
            ? d3.scaleLinear().domain([0, maxY || 1]).nice(5).range([height, 0])
            : d3.scaleLinear().domain([0, maxY*1.05]).range([height, 0])
        drawAxes(scaleX, scaleY, width, height, ticks)

        // magnitude rows: lay the rows out down the chart height (equal heights), each with its own nice-rounded max.
        // Each row: header strip, chart, its own x-axis (the last row uses the shared one), gap.
        let panels = null
        if (type === 'graph' && magnitudeRows) {
            const n = magnitudeRows.length
            const h = Math.max(30, (height - n * STRIP_H - (n - 1) * (ROW_AXIS_H + ROW_GAP)) / n)
            panels = magnitudeRows.map((p, i) => {
                const stackMax = d3.max(visibleRows, row => d3.sum(p.keys, k => row[k] ?? 0)) || 0
                return { ...p, maxY: stackMax, h, y: STRIP_H + i * (h + STRIP_H + ROW_AXIS_H + ROW_GAP), last: i === n - 1 }
            })
            // the shared chart's own y-axis and grid aren't used with magnitude rows
            d3.select('#graph').select(':scope > .y').selectAll('*').remove()
            d3.select('#graph').select(':scope > .axis-grid').selectAll('*').remove()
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
        if (type === 'graph') drawGraph(rollup, scaleX, scaleY, panels, width, height, ticks)
        else d3.select('#graph').selectAll('g.graph-panels, g.graph-top-strip').remove()   // record counts only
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
                // sex is one choice at a time: hovering the other sex also previews the selected one turning off
                if (type === 'gender' && !on) graphFilter.gender.filter(g => g !== id && g !== -1).forEach(g => {
                    d3.select('#geometry-' + g).classed('vizHoverInactive', true)
                    d3.select('#btn-' + g).classed('bandPreviewOff', true)
                })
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
                if (type === 'gender') {
                    d3.select('#gender-svg').selectAll('.arc-path').classed('vizHoverInactive', false)
                    d3.select('#gender-labels').selectAll('.band').classed('bandPreviewOff', false)
                }
                // pie: put the selected slices back on top so their outline isn't covered again
                if (type === 'gender') d3.select('#gender-svg').selectAll('.arc').filter(d => graphFilter.gender.includes(d.data.id)).raise()
            } else {
                d3.select('#geometry-' + id).classed('vizHoverInactive',false)
                d3.select('#geometry-' + id).classed('vizHoverActive',false)    
            }
        }
    }
    // CROSS-FILTERING: each filter value has 'sum' (the records / persons the OTHER groups' selections keep) and
    // 'total' (no selections). Age bars and visit types show the sum on the unfiltered scale (so a selection elsewhere
    // shrinks them); sex pie slices keep their unfiltered angles and shrink
    // toward the centre to their filtered share. Everything animates
    const totalOf = d => d.total ?? d.sum
    const filterOn = g => !graphFilter[g].includes(-1)
    const crossOn = g => ['gender', 'age', 'source'].some(k => k !== g && filterOn(k))
    // select filter
    function filterSelect(id,type) {
        let all = []
        let filtered = []
        let curr = graphFilter[type]
        // sex: one choice at a time (both would be the same as no filter). Clicking a sex selects only it, clicking the
        // selected one again turns the filter off ([-1])
        if (type === 'gender') {
            filtered = curr.includes(id) ? [-1] : [id]
            setGraphFilter(prev => ({...prev, gender: filtered}))
            return
        }
        // age: nothing is selected while the filter is off ([-1]); clicking selects a band, clicking it again deselects
        // it. Deselecting the last band, or selecting every band, turns the filter off
        if (type === 'age') {
            const holding = cancelAllAges()   // every band showing selected (about to fade): treat them all as selected
            if (holding) curr = filterData.age.map(d => d.id)
            if (curr.includes(-1)) filtered = [id]
            else if (curr.includes(id)) filtered = curr.filter(d => d !== id)
            else filtered = [...curr, id]
            if (filtered.length >= filterData.age.length) return selectAllAges()
            if (filtered.length === 0) filtered = [-1]
            setGraphFilter(prev => ({...prev, age: filtered}))
            return
        }
        if (type === 'age') all = filterData.age.map(d => d.id)
        if (type === 'source') all = filterData.source.map(obj => obj.codes).flat().filter(s => totalOf(s) > 0).map(s => s.id)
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
    const ageSelected = () => allAgesTimer.current ? filterData.age.map(d => d.id)
        : graphFilter.age.includes(-1) ? [] : graphFilter.age
    // the ages a drag leaves selected ([] = none; every band = all of them)
    function brushedAges(ids) {
        const current = ageSelected()
        return brushMode === 'add'
            ? [...new Set([...current, ...ids])]
            : current.filter(a => !ids.includes(a))
    }
    // stop a pending all-ages fade; true if one was pending
    function cancelAllAges() {
        if (!allAgesTimer.current) return false
        clearTimeout(allAgesTimer.current)
        allAgesTimer.current = null
        return true
    }
    // every age band selected = no age filter: show them all selected, then after a pause fade to the 'no filter' state
    function selectAllAges() {
        cancelAllAges()
        filterData.age.forEach(d => paintAge(d.id, true))
        allAgesTimer.current = setTimeout(() => {
            allAgesTimer.current = null
            setAgeFading(true)
            setGraphFilter(prev => ({...prev, age: [-1]}))
            setTimeout(() => setAgeFading(false), ALL_AGES_FADE + 50)
        }, ALL_AGES_HOLD)
    }
    useEffect(() => () => clearTimeout(allAgesTimer.current), [])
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
                const ages = brushedAges(ageRange(x1, x2))
                if (ages.length >= filterData.age.length) {
                    brushing = false
                    return selectAllAges()
                }
                cancelAllAges()
                const result = ages.length === 0 ? [-1] : ages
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

    // height of the year charts (record counts, prevalence, incidence) and the measurement histogram: from where the svg starts, under the controls
    // row, to the bottom of the graph pane, so the "Year" label always ends up just above it (the formula in
    // sizeLabelArea drifts with the window size). The svg runs CHART_OVERHANG past the pane: its last ~17px are empty.
    const CHART_OVERHANG = 8
    function chartHeightToPane(fallback) {
        const rl = document.getElementById('rootline-container')
        const pane = document.getElementById('graph-section-container')
        if (!rl || !pane || rl.offsetParent === null) return fallback
        const top = rl.getBoundingClientRect().bottom + parseFloat(getComputedStyle(rl).marginBottom)
        const bottom = Math.min(pane.getBoundingClientRect().bottom, window.innerHeight)
        const h = Math.floor(bottom - top + CHART_OVERHANG)
        return h > 100 ? h : fallback
    }
    function sizeLabelArea() {
        const group = document.getElementById('graph-group')
        const h = group.clientHeight
        const toggleH = document.getElementById('labels-handle')?.offsetHeight ?? 0
        const body = labelsOpen ? Math.max(h * 0.15 - margin, 0) : 0

        d3.select('#graph-labels')
            .style('max-height', body + 'px')
            .style('overflow-y', labelsOpen ? 'auto' : 'hidden')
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

    // the graph filters become dropdowns when the sidebar is expanded (button), or dragged open so far that the graph
    // pane is at most COMPACT_FILTERS_AT of the window (the drag allows 40%–60%)
    const COMPACT_FILTERS_AT = 0.45
    // the same narrow pane puts the chart controls (Group by ... Total Counts) on two rows
    const [narrowHeader, setNarrowHeader] = useState(false)
    // the charts re-measure the room under the controls row when it changes height
    useEffect(() => { setLayoutTick(t => t + 1) }, [narrowHeader])
    const isCompact = () => {
        const w = document.getElementById('graph-section')?.clientWidth ?? 0
        return w <= window.innerWidth * COMPACT_FILTERS_AT || graphSectionWidth === '40vw'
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
        setNarrowHeader(compact)

        d3.select('#graph-filters').style('display', 'flex')
        d3.selectAll('#gender-viz, #age-viz, #source-viz').style('display', collapsed ? 'none' : 'flex')

        d3.selectAll('#gender-filter, #age-filter').style('display', compact ? 'none' : null)
        // display (not just visibility) so the hidden dropdown's selection chips don't widen the container when not compact
        d3.selectAll('#gender-collapsed, #age-collapsed')
            .style('display', compact ? null : 'none')
            .style('visibility', compact ? 'visible' : 'hidden')
            .style('height', compact ? 'auto' : 0)

        d3.select('#source-collapsed')
            .style('visibility', collapsed ? 'visible' : 'hidden')
            .style('height', collapsed ? 'auto' : 0)

        d3.select('#open-btn').style('display', !compact && !openFilters ? 'flex' : 'none')
        d3.select('#close-btn').style('display', !compact && openFilters ? 'flex' : 'none')

        sizeDropdownHeaders()
        sizeSourceTitle()
    }

    // Visit type title: may run up to 12px before the (absolutely positioned) Collapse / Expand filters button
    function sizeSourceTitle() {
        const row = document.querySelector('#source-container .filter-title-row')
        const btn = ['close-btn', 'open-btn'].map(id => document.getElementById(id)).find(el => el && el.style.display !== 'none')
        if (!row) return
        if (!btn) { row.style.maxWidth = ''; return }
        const room = btn.getBoundingClientRect().left - row.getBoundingClientRect().left - 12
        row.style.maxWidth = Math.max(room, 0) + 'px'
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
        // dragging the sidebar: switch between filters and dropdowns as the graph pane crosses the threshold
        const pane = document.getElementById('graph-section')
        let compact = isCompact(), frame = null
        const observer = pane && new ResizeObserver(() => {
            cancelAnimationFrame(frame)
            frame = requestAnimationFrame(() => {
                if (isCompact() === compact) return
                compact = isCompact()
                applyFilterLayout()
            })
        })
        if (pane) observer.observe(pane)
        return () => {
            window.removeEventListener('resize', applyFilterLayout)
            observer?.disconnect()
            cancelAnimationFrame(frame)
        }
    }, [openFilters, graphSectionWidth, filterData])

    // re-measure once the Visit type title has re-rendered with a new selection
    useEffect(() => { sizeSourceTitle() }, [graphFilter.source])

    // FILTER TITLES: the filter's name (light when off, dark when on, like the sidebar's Level / Class),
    // followed while it's on by a white chip with what's selected and a clear button
    function filterTitle(label, summary, onClear) {
        const active = !!summary
        return (
            // the slot takes the container's width (set by the chart below) without adding to it, so a long summary scrolls inside the chip instead of widening the filter
            <div className = 'filter-title-slot'>
                <div className = {`flex filter-title-row ${active ? 'active' : ''}`}>
                    <p className = 'filterLabel filter-name'>{label}</p>
                    {active && (
                        <div className = 'btn flex filter-title filterActive' title = {`${summary} (click to clear)`} onClick = {onClear}>
                            <p className = 'filterLabel'>{summary}</p>
                            <span className = "filter-clear"><FontAwesomeIcon icon={faX} /></span>
                        </div>
                    )}
                </div>
            </div>
        )
    }
    // one selected: "Male" / "Female"; both: "M,F"
    function genderSummary() {
        if (graphFilter.gender.includes(-1)) return null
        const ids = [...graphFilter.gender].sort()
        if (ids.length === 1) return { 8507: 'Male', 8532: 'Female' }[ids[0]] ?? String(ids[0])
        const short = { 8507: 'M', 8532: 'F' }
        return ids.map(id => short[id] ?? id).join(',')
    }
    // every selected range, neighbouring bands merged: "20–99", "0–19, 60–69" (scrolls inside the chip when long)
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
        return text.join(', ')
    }
    // every included visit type: "PRIM_OUT, RE, Death" (scrolls inside the chip when long)
    function sourceSummary() {
        if (graphFilter.source.includes(-1) || !filterData.source) return null
        const codes = filterData.source.flatMap(d => d.codes)
        const names = graphFilter.source.map(id => codes.find(c => c.id === id)?.code ?? id)
        return names.join(', ')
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
                // cross-filtering: the circle keeps its size and the split between the sexes changes to the filtered
                // counts (the unfiltered split while the other groups select nothing, or when they leave no counts)
                const crossSum = d3.sum(filterData.gender, d => d.sum ?? 0)
                const pieData = d3.pie().value(d => crossOn('gender') && crossSum > 0 ? (d.sum ?? 0) : totalOf(d)).sort(null)(filterData.gender)
                // a selected slice's outline (1.5, centred on its edge) ends exactly on the circle: the slice is half
                // the outline smaller. The pie is also clipped to the circle, so the hover outline can't stick out.
                const OUTLINE_HALF = 0.75
                const sliceR = d => radius - (graphFilter.gender.includes(d.data.id) ? OUTLINE_HALF : 0)
                d3.select('#gender-svg').selectAll('clipPath#gender-clip').data([null]).join(enter => {
                    const cp = enter.append('clipPath').attr('id', 'gender-clip')
                    cp.append('circle').attr('cx', 0).attr('cy', 0)
                    return cp
                }).select('circle').attr('r', radius)
                const sliceArc = a => a.endAngle === a.startAngle ? null : d3.arc().innerRadius(0).outerRadius(a.r)(a)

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
                            .attr('clip-path', 'url(#gender-clip)')
                            .attr("d", d => sliceArc({ ...d, r: sliceR(d) }))
                            .each(function (d) { this._current = { startAngle: d.startAngle, endAngle: d.endAngle, r: sliceR(d) } })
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
                            .attr('clip-path', 'url(#gender-clip)')
                            .classed('vizInactive', d => !graphFilter.gender.includes(d.data.id))
                            .classed('vizActive', d => graphFilter.gender.includes(d.data.id))
                            .on("mouseover", (e,d) => filterHover(d.data.id, "enter",'gender'))
                            .on("mouseout", (e,d) => filterHover(d.data.id, "leave",'gender'))
                            .on("click", (e,d) => filterSelect(d.data.id, "gender"))
                            // animate the slice angles from where they were (string tweening would distort the arcs)
                            .transition()
                            .attrTween("d", function (d) {
                                const to = { startAngle: d.startAngle, endAngle: d.endAngle, r: sliceR(d) }
                                const i = d3.interpolate(this._current ?? to, to)
                                this._current = to
                                return t => sliceArc(i(t)) ?? ''
                            })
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
                const scaleHeight = d3.scaleLinear().domain([0,d3.max(filterData.age, totalOf)]).range([0,30])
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
                // (the collapsed Visit type dropdown is sized by flex: it fills the room Sex and Age leave, see #source-collapsed)
                // const filteredSources = filterData.source.map(obj => ({...obj,codes:obj.codes.filter(c => c.sum !== 0)})).filter(obj => obj.codes.length > 0)
                // const allFiltered = filteredSources.map(d => d.codes).flat().map(d => d.id)
                // const categorySums = filteredSources.map(obj => d3.sum(obj.codes.map(c => c.sum)))
                // const scaleWidth = d3.scaleLinear().domain([0,d3.extent(categorySums)[1]]).range([5,sourceWidth])
                const filteredSources = filterData.source
                    .map(obj => {
                        const codes = obj.codes.filter(c => totalOf(c) !== 0)
                        return { ...obj, codes, total: d3.sum(codes, totalOf) }
                    })
                    .filter(obj => obj.codes.length > 0)
                    .sort((a, b) => d3.descending(a.total, b.total))   

                const allFiltered = filteredSources.map(d => d.codes).flat().map(d => d.id)
                // widths: the filtered numbers on the unfiltered scale (the largest category's total fills the width),
                // so a selection in another group visibly shrinks them, like the age bars
                const categorySums = filteredSources.map(obj => obj.total)
                const maxCategorySum = d3.max(categorySums) || 0
                const minCategorySum = d3.min(categorySums)
                const scaleWidth = d3.scaleLinear().domain([0, maxCategorySum || 1]).range([5, 100])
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
                            .classed('category-check-box checkBox btn',true)
                            .classed('checked', d => d.codes.map(c => c.id).every(id => graphFilter.source.includes(id)) || graphFilter.source.includes(-1))
                            .on('click',(e,d) => {addAllSourceCategory(allFiltered,d)})
                        checkBox.append('i')
                            .classed('fa-solid fa-check',true)
                        category.selectAll(".source").data(d => d.codes, d => d.key)
                            .join(enter => {
                                const container = enter.append('div')
                                    .classed('source flex',true)  
                                    .style('opacity', d => totalOf(d) > 0 ? 1 : 0.2) 
                                    .style('pointer-events', d => totalOf(d) > 0 ? 'all' : 'none')
                                container.append('div') 
                                    .classed('source-check-box checkBox',true)
                                    .each(function () { d3.select(this).append('i').classed('fa-solid fa-check', true) })
                                    .attr('id', d => 'check-box-'+d.id)
                                    .classed('checked', d => graphFilter.source.includes(d.id) || (graphFilter.source.includes(-1) && totalOf(d) > 0))
                                    .on('click', (e,d) => {
                                        e.stopPropagation()
                                        filterSelect(d.id,'source')
                                    })
                                container.append('p')
                                    .classed('source-p btn',true)
                                    .attr('id', d => 'source-'+d.id)
                                    .style('font-weight', d => graphFilter.source.includes(d.id) || (graphFilter.source.includes(-1) && totalOf(d) > 0)? 500 : 400)
                                    .style('color', d => graphFilter.source.includes(d.id) || (graphFilter.source.includes(-1) && totalOf(d) > 0)? '#1d1d23' : '#565867')
                                    .html(d => d.code)    
                            },update => {
                                update 
                                    .style('opacity', d => totalOf(d) > 0 ? 1 : 0.2) 
                                    .style('pointer-events', d => totalOf(d) > 0 ? 'all' : 'none')
                                update.select('.source-check-box')
                                    .classed('checked', d => graphFilter.source.includes(d.id) || (graphFilter.source.includes(-1) && totalOf(d) > 0))
                                    .on('click', (e,d) => {
                                        e.stopPropagation()
                                        filterSelect(d.id,'source')
                                    })
                                update.select('.source-p')
                                    .style('font-weight', d => graphFilter.source.includes(d.id) || (graphFilter.source.includes(-1) && totalOf(d) > 0)? 500 : 400)
                                    .style('color', d => graphFilter.source.includes(d.id) || (graphFilter.source.includes(-1) && totalOf(d) > 0)? '#1d1d23' : '#565867')
                                    .html(d => d.code)
                            })      
                    },update => {
                        update.selectAll('.category-dropdown-p')
                            .style('font-weight', d => d.codes.map(c => c.id).every(id => graphFilter.source.includes(id)) || graphFilter.source.includes(-1) ? 500 : 400)
                        update.selectAll('.category-check-box')
                            .classed('checked', d => d.codes.map(c => c.id).every(id => graphFilter.source.includes(id)) || graphFilter.source.includes(-1))
                            .on('click',(e,d) => {addAllSourceCategory(allFiltered,d)})
                        update.selectAll(".source").data(d => d.codes, d => d.key)
                            .join(enter => {
                                const container = enter.append('div')
                                    .classed('source flex',true)  
                                    .style('opacity', d => totalOf(d) > 0 ? 1 : 0.2) 
                                    .style('pointer-events', d => totalOf(d) > 0 ? 'all' : 'none')
                                container.append('div') 
                                    .classed('source-check-box checkBox',true)
                                    .each(function () { d3.select(this).append('i').classed('fa-solid fa-check', true) })
                                    .attr('id', d => 'check-box-'+d.id)
                                    .classed('checked', d => graphFilter.source.includes(d.id) || (graphFilter.source.includes(-1) && totalOf(d) > 0))
                                    .on('click', (e,d) => {
                                        e.stopPropagation()
                                        filterSelect(d.id,'source')
                                    })
                                container.append('p')
                                    .classed('source-p btn',true)
                                    .attr('id', d => 'source-'+d.id)
                                    .style('font-weight', d => graphFilter.source.includes(d.id) || (graphFilter.source.includes(-1) && totalOf(d) > 0)? 500 : 400)
                                    .style('color', d => graphFilter.source.includes(d.id) || (graphFilter.source.includes(-1) && totalOf(d) > 0)? '#1d1d23' : '#565867')
                                    .html(d => d.code)    
                            },update => {
                                update 
                                    .style('opacity', d => totalOf(d) > 0 ? 1 : 0.2) 
                                    .style('pointer-events', d => totalOf(d) > 0 ? 'all' : 'none')
                                update.select('.source-check-box')
                                    .classed('checked', d => graphFilter.source.includes(d.id) || (graphFilter.source.includes(-1) && totalOf(d) > 0))
                                    .on('click', (e,d) => {
                                        e.stopPropagation()
                                        filterSelect(d.id,'source')
                                    })
                                update.select('.source-p')
                                    .style('font-weight', d => graphFilter.source.includes(d.id) || (graphFilter.source.includes(-1) && totalOf(d) > 0)? 500 : 400)
                                    .style('color', d => graphFilter.source.includes(d.id) || (graphFilter.source.includes(-1) && totalOf(d) > 0)? '#1d1d23' : '#565867')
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
                                setHoverTitle(e.currentTarget, { 'Long.': 'Longitudinal', 'Reg.': 'Registry' }[d.key])
                            })
                            .on('mouseout', (e,d) => {
                            })
                        const checkBox = label.append('div')
                            .classed('source-check-box checkBox btn',true)
                            .classed('checked', d => d.codes.map(c => c.id).every(id => graphFilter.source.includes(id)) || graphFilter.source.includes(-1))
                        checkBox.append('i')
                            .classed('fa-solid fa-check',true)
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
                                setHoverTitle(e.currentTarget, { 'Long.': 'Longitudinal', 'Reg.': 'Registry' }[d.key])
                            })
                            .on('mouseout', (e,d) => {
                            })
                        update.selectAll('.source-check-box')
                            .classed('checked', d => d.codes.map(c => c.id).every(id => graphFilter.source.includes(id)) || graphFilter.source.includes(-1))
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
                sourceViz.selectAll('.source-overflow').remove()

                // the max marker: the largest category's (cross-filtered) count, as the last item in that category's
                // row (a flex box), so it sits at the row's end; label and tick are drawn just above it (see .source-max).
                // The .source-axis row above the bars only keeps their room.
                const sumOf = c => c.sum ?? totalOf(c)
                const largest = d3.greatest(filteredSources, cat => d3.sum(cat.codes, sumOf))
                const largestSum = largest ? d3.sum(largest.codes, sumOf) : 0
                sourceViz.selectAll('.source-axis').data([null]).join('div').attr('class', 'source-axis').lower().selectAll('*').remove()
                sourceViz.selectAll('.category').each(function (cat) {
                    const marker = d3.select(this).selectAll('.source-max')
                        .data(largest && cat.key === largest.key && largestSum > 0 ? [largestSum] : [])
                        .join(enter => {
                            const div = enter.append('div').attr('class', 'source-max num')
                            div.append('p').attr('class', 'source-axis-label')
                            div.append('div').attr('class', 'source-axis-tick')
                            return div
                        })
                    marker.raise().select('.source-axis-label').text(d => abbreviateNumber(d))
                })

                const sourceSelections = !graphFilter.source.includes(-1) && !allSources.filter(s => totalOf(s) > 0).map(s => s.id).every(id => graphFilter.source.includes(id)) ? graphFilter.source.map(id => allSources.find(d => d.id === id).code) : ['All']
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
                        .each(function () { d3.select(this).append('i').classed('fa-solid fa-check', true) })
                    c.append('p').classed('source-p btn', true)
                    return c
                })
            rows.select('.source-check-box')
                .classed('checked', d => isOn(d.id))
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
                const outerHeight = chartHeightToPane(containerHeight)
                const innerWidth = outerWidth - chartMargin.left - chartMargin.right
                const innerHeight = outerHeight - chartMargin.top - chartMargin.bottom

                // small multiples: hand the room over to the card grid (React lays it out, drawHierarchyGrid draws it)
                if (!singleChart) {
                    // from under the controls row to the bottom of the graph pane (#graph-container itself can stop short
                    // of it; the single chart just overflows it)
                    const rl = document.getElementById('rootline-container')
                    const gridTop = rl.getBoundingClientRect().bottom + parseFloat(getComputedStyle(rl).marginBottom)
                    const paneBottom = Math.min(document.getElementById('graph-section-container').getBoundingClientRect().bottom, window.innerHeight)
                    const gridH = Math.max(CARD_MIN_H, Math.floor(paneBottom - gridTop - GRID_BOTTOM_GAP))
                    setMultiplesSize(prev => prev && prev.w === outerWidth && prev.h === gridH ? prev : { w: outerWidth, h: gridH })
                    return
                }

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
    }, [countType,extent,stackData,graphSectionWidth,openFilters,showRootLine,labelsOpen,stackOrder,magnitudeRows,lineOn,splitBy,layoutTick,plotConcepts,chartLine,singleChart,pinnedKey,pinMode])

    // HIERARCHY / CONCEPT VIEWS: draw the cards once React has laid them out
    useEffect(() => {
        if (countType !== 'record') return
        if (hierarchyGrid) drawHierarchyGrid()
        if (fitGrid) drawFitGrid()
        else if (conceptGrid) drawConceptGrid()
    }, [countType,hierarchyGrid,conceptGrid,fitGrid,extent,stackData,lineOn,stackOrder,annotations,pinnedKey,pinMode])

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
        // the data is fetched only after the count type is picked: other changes (layout, hover) can re-run this first
        const plotData = countType === 'prevalence' ? prevalenceData : countType === 'incidence' ? incidenceData : null
        if (!Array.isArray(plotData)) return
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
            const outerHeight = chartHeightToPane(containerHeight)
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

            getGraph(plotData, innerWidth, innerHeight, ticks, 'plot')
            drawAxisLabels(innerWidth, innerHeight, chartMargin, "Year", yLabel)
        }
    }, [prevalenceData,incidenceData,graphSectionWidth,openFilters,extent,hovered,labelsOpen,layoutTick])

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
            const outerHeight = chartHeightToPane(containerHeight)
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
    },[measurementData,graphSectionWidth,openFilters,labelsOpen,layoutTick])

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

    // upset (person counts): single concepts first, then the largest intersections, top 40
    const upsetGroups = useMemo(() => {
        if (!Array.isArray(personData)) return []
        return [...personData].sort((a, b) => {
            const aSize = a.group.split('-').length
            const bSize = b.group.split('-').length
            if (aSize === 1 && bSize > 1) return -1
            if (aSize > 1 && bSize === 1) return 1
            return b.person_counts - a.person_counts
        }).slice(0, 40)
    }, [personData])
    // graph labels: only the concepts the chart shows. The upset (Person Counts) and the histogram (Lab Values) leave
    // out concepts with no data; the other charts draw every concept (Prevalence / Incidence: zeros as a flat row of dots)
    const toId = t => Number(String(t).replace(/\D/g, ''))
    const labelConcepts = useMemo(() => {
        if (countType === 'person' && Array.isArray(personData))
            return new Set(upsetGroups.flatMap(d => d.group.split('-')).map(toId))
        if (countType === 'measurement' && Array.isArray(measurementData) && measurementData.length > 0)
            return new Set(measurementData.filter(d => +d.n_events > 0).map(d => toId(d.tagged_conceptid)))
        return null
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [countType, personData, upsetGroups, measurementData])

    const orderedConcepts = useMemo(() => {
        if (stackOrder !== 'size' || !stackData || stackData.length === 0) return plotConcepts
        const total = c => d3.sum(stackData, row => row[c.name] ?? 0)
        return [...plotConcepts].sort((a, b) => total(b) - total(a))
    }, [plotConcepts, stackData, stackOrder])

    // LABELS
    useEffect(()=> {
        const groups = d3.group(labelConcepts ? orderedConcepts.filter(c => labelConcepts.has(c.name)) : orderedConcepts, d => d.name)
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
                        setHoverTitle(el, 'Show concept')
                    })
                    .on('mouseout', e => {
                        d3.select(e.currentTarget).transition().style('opacity', 0.3)
                    })
                    .on('click', e => {
                        e.stopPropagation()
                        updateConcepts(getNewInclusions(node, 'show'))
                    })

                label.select('.label-eye')
                    .style('display', !node ? 'none'
                        : (((countType === 'record' && node.record_counts === 0) || (countType === 'person' && node.person_counts === 0)) && !node.leaf) || node.levels === '-1' ? 'none'
                        : !inclusions.includes(name) && !node.leaf ? 'none' : 'inline-block')
                    .on('mouseover', e => {
                        const el = e.currentTarget
                        setHoverTitle(el, 'Hide concept')
                    })
                    .on('mouseout', e => {
                    })
                    .on('click', e => {
                        e.stopPropagation()
                        updateConcepts(getNewInclusions(node, 'hide'))
                    })

                label.select('.label-search')
                    .style('display', rootConcepts.includes(name) ? 'none' : 'inline-block')
                    .on('mouseover', e => {
                        const el = e.currentTarget
                        setHoverTitle(el, 'Select concept')
                    })
                    .on('mouseout', e => {
                        showConfirmationPopup(name, 'leave', e)
                    })
                    .on('click', e => {
                        e.stopPropagation()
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
    },[orderedConcepts,hovered,labelConcepts])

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
                <p id = "upset-concept"></p>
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
                        <div className = {`filterContainerVert ${graphFilter.gender.includes(-1) ? 'filter-all' : ''}`} id = "gender-container" style = {{display: filterData.gender ? filterData.gender.length === 0 ? 'none' : 'flex' : 'none'}}>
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

                        <div className = {`filterContainerVert ${graphFilter.age.includes(-1) ? 'filter-all' : ''} ${ageFading ? 'filter-fading' : ''}`} id = "age-container" style = {{display: filterData.age ? filterData.age.length === 0 ? 'none' : 'flex' : 'none'}}>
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
                            {/* the graph area is cleared at once; the spinner and text only appear after LOADER_DELAY */}
                            <LoadingSpinner textId = "graph-loading-text" text = "Loading graph" />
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
                            <div className = {`flex ${countType === 'record' && !singleChart ? 'compact' : ''} ${expandedView || (countType === 'record' && splitBy === 'concept') ? 'expanded' : ''} ${narrowHeader ? 'two-rows' : ''}`} id = "rootline-container">
                                {/* an expanded card: Back to the split view (its name goes on its own line below the controls) */}
                                {expandedView &&
                                    <div className = "btn flex expanded-back" role = "button" title = "Back to the split view (Esc)" onClick = {() => setExpanded(null)}>
                                        <FontAwesomeIcon icon = {faArrowLeft} className = "expanded-back-icon" />
                                        <p>Back</p>
                                    </div>}
                                {/* year range: plain text while the full range shows; the same white chip and round clear button as the graph filter titles once zoomed */}
                                <div className = {`btn flex filter-title ${yearSelection ? 'filterActive' : ''}`} style = {{display: expandedView ? 'none' : undefined}}
                                    title = {yearSelection && extent ? `${extent[0]}-${extent[1]} (click to clear)` : undefined}
                                    onClick = {() => resetZoom()}>
                                    <p className = 'filterLabel'>{extent && extent[0]+'-'+extent[1]}</p>
                                    {yearSelection && <span className = "filter-clear"><FontAwesomeIcon icon={faX} /></span>}
                                </div>
                                <div className={`flex rl-controls ${countType === 'record' ? 'on' : ''}`} style={{gap: 10,display: countType === 'record' ? 'flex' : 'none'}}>
                                    <div className = "flex rl-pair">
                                    <p className = "order-label">Group by</p>
                                    <div className = 'toggle' id = "split-toggle">
                                        <div className = 'mainBtn slider' id = 'slider-split'>''</div>
                                        {splitOptions.map(o => (
                                            <div key = {o.id} className = {`btn toggle-itm ${o.disabled ? 'disabled' : ''}`} role = 'button' aria-pressed = {splitBy === o.id} aria-disabled = {!!o.disabled}
                                                id = {'split-' + o.id}
                                                title = {o.disabled ? 'Coming soon' : undefined}
                                                onClick = {() => { if (!o.disabled) { setSplitByPref(o.id); setExpanded(null) } }}
                                                style = {{fontWeight: splitBy === o.id ? 500 : 400, color: splitBy === o.id ? '#1d1d23' : '#565867'}}>{o.label}</div>
                                        ))}
                                    </div>
                                    </div>
                                    <div className = {`flex split-switch-container ${magnitudeAvailable ? '' : 'disabled'}`}
                                        title = {magnitudeAvailable ? 'Split the charts into rows of similar magnitude, each with its own y-axis' : 'Everything is already within the same magnitude'}>
                                        <p className = {`order-label ${magnitudeOn ? 'on' : ''}`}>Magnitude split</p>
                                        <label className = "rootline-switch">
                                            <input type = "checkbox" checked = {magnitudeOn} disabled = {!magnitudeAvailable} onChange = {e => setMagnitudePref(e.target.checked)} />
                                            <span className = "rootline-slider"></span>
                                        </label>
                                    </div>
                                    {/* sidebar expanded: the controls break onto a second row here */}
                                    <div className = "rl-break"></div>
                                    <div className = "flex rl-pair">
                                    <p className = "order-label">Order by</p>
                                    <div className = 'toggle' id = "order-toggle">
                                        <div className = 'mainBtn slider' id = 'slider-order'>''</div>
                                        <div className = 'btn toggle-itm' role = 'button' aria-pressed = {stackOrder === 'hierarchy'} id = 'order-hierarchy' onClick = {() => setStackOrder('hierarchy')} style = {{fontWeight: stackOrder === 'hierarchy' ? 500 : 400, color: stackOrder === 'hierarchy' ? '#1d1d23' : '#565867'}}>Hierarchy</div>
                                        <div className = 'btn toggle-itm' role = 'button' aria-pressed = {stackOrder === 'size'} id = 'order-size' onClick = {() => setStackOrder('size')} style = {{fontWeight: stackOrder === 'size' ? 500 : 400, color: stackOrder === 'size' ? '#1d1d23' : '#565867'}}>Size</div>
                                    </div>
                                    </div>
                                </div>
                                <div className = {`flex rl-total ${rootLineAllowed ? '' : 'rootline-disabled'}`} style = {{display: countType === 'record' ? 'flex' : 'none'}}
                                    title = {rootLineAllowed ? undefined : 'Only available in the Hierarchy view and in the Combined view without magnitude rows'}>
                                    <div className = 'flex btn' style = {{pointerEvents:lineOn ? 'all' : 'none'}} onMouseEnter={() => {setHovered(['rootline'])}} onMouseLeave={() => {setHovered([])}}>
                                        <img className = 'marginRightLg' id = "rootline-icon" style = {{opacity:lineOn ? 1 : 0.3}} src={rootLineIcon} alt="root descendants line icon"/>
                                        <p className={`marginRight ${lineOn ? 'selectedText' : ''}`} style = {{color:lineOn ? '#1d1d23' : '#565867'}}>Total Counts</p>
                                    </div>
                                    <label className="rootline-switch">
                                        <input
                                            type="checkbox"
                                            checked={lineOn}
                                            disabled={!rootLineAllowed}
                                            onChange={() => setShowRootLine(prev => !prev)}
                                        />
                                        <span className="rootline-slider"></span>
                                    </label>
                                </div> 
                                {/* concept view: the hovered graph's readout, with Zoom to fit / Reset zoom at the right of the same line */}
                                {countType === 'record' && splitBy === 'concept' && !expandedView &&
                                    <div className = "cg-readout-row" style = {{height: READOUT_H}}>
                                        <p id = "cg-readout" className = "graph-card-title expanded-name" style = {{height: READOUT_H, paddingRight: pinnedKey !== null ? 400 : 100}}></p>
                                        <div className = "cg-readout-actions">
                                            {pinnedKey !== null && <>
                                                <div className = "pin-mode" role = "group" aria-label = "Pinned line scale">
                                                    {[['values', 'Values'], ['shape', 'Shape']].map(([id, label]) => (
                                                        <div key = {id} className = {`btn pin-mode-itm ${pinMode === id ? 'on' : ''}`} role = "button" aria-pressed = {pinMode === id}
                                                            title = {id === 'values' ? 'Pinned line on each graph\'s own axis' : 'Pinned line scaled to each graph\'s peak'}
                                                            onClick = {() => setPinMode(id)}>{label}</div>
                                                    ))}
                                                </div>
                                                <span className = "pin-chip" title = {getConceptInfo(pinnedKey)?.concept_name}>
                                                    <FontAwesomeIcon icon = {faThumbtack} className = "pin-chip-icon" />
                                                    <span className = "pin-chip-name">{getConceptInfo(pinnedKey)?.concept_name ?? String(pinnedKey)}</span>
                                                    <span className = "btn pin-chip-x" role = "button" title = "Unpin" onClick = {() => setPinnedKey(null)}>×</span>
                                                </span>
                                            </>}
                                            <div className = "btn icon-btn concept-fit-btn" role = "button" aria-pressed = {conceptFit}
                                                onClick = {() => setConceptFit(v => !v)}>
                                                {conceptFit ? 'Reset zoom' : 'Zoom to fit'}
                                            </div>
                                        </div>
                                    </div>}
                                {expandedView &&
                                    <p className = "graph-card-title expanded-name" title = {`${expandedView.name} ${expandedView.code}`}>
                                        <span className = "graph-card-name">{expandedView.name}</span>
                                        <span className = "graph-card-code num">{expandedView.code}</span>
                                    </p>}
                            </div>
                            <svg id = "graph" style = {{display: (countType === 'record' && singleChart) || countType === 'prevalence' || countType === 'incidence' ? 'block' : 'none', overflow: 'visible'}}>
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
                            {/* HIERARCHY VIEW: one card per hierarchy (charts drawn by drawHierarchyGrid); with magnitude rows,
                                each row of similar-sized hierarchies gets a rail with its peak range and shared y-axis */}
                            {countType === 'record' && hierarchyGrid && multiplesSize &&
                                <div id = "graph-multiples" className = "scroll-container" style = {{height: multiplesSize.h, width: multiplesSize.w}}>
                                    {hierarchyGrid.rows.map((row, i) => (
                                        <div key = {row.id} className = "mult-row" style = {{
                                            gridTemplateColumns: (magnitudeOn ? RAIL_W + 'px ' : '') + `repeat(${hierarchyGrid.cols}, ${hierarchyGrid.cardW}px)`,
                                            gap: GRID_GAP, marginBottom: i < hierarchyGrid.rows.length - 1 ? GRID_GAP : 0}}>
                                            {magnitudeOn &&
                                                <div className = "mult-rail" style = {{gridRow: `span ${row.lines}`}}>
                                                    <span className = {`mult-chip level-${Math.min(row.level, 3)}`}>{row.chip}</span>
                                                    <svg id = {'rail-' + row.id} className = "mult-rail-axis" width = {RAIL_W} height = {row.lines * hierarchyGrid.cardH + (row.lines - 1) * GRID_GAP}></svg>
                                                </div>}
                                            {row.cards.map(card => (
                                                <div key = {card.id} className = "graph-card" style = {{height: hierarchyGrid.cardH}}>
                                                    <div className = "graph-card-header" style = {{height: CARD_HEADER_H}} title = "Click to expand" onClick = {() => expandCard(card)}>
                                                        <p className = "graph-card-title" title = {`${card.name} ${card.code}`}>
                                                            <span className = "graph-card-name">{card.name}</span>
                                                            <span className = "graph-card-code num">{card.code}</span>
                                                        </p>
                                                        <p className = "graph-card-count num">{card.keys.length} concept{card.keys.length === 1 ? '' : 's'}</p>
                                                    </div>
                                                    <svg id = {'card-svg-' + card.id} className = "graph-card-svg" width = {hierarchyGrid.cardW - 2} height = {hierarchyGrid.cardH - CARD_HEADER_H - 2}></svg>
                                                </div>
                                            ))}
                                        </div>
                                    ))}
                                </div>}
                            {/* CONCEPT VIEW: a column per hierarchy with 2+ cards across; bands run across the columns, each with a
                                rail holding its peak range and y-axes. Scrolls both ways; the rail and column headers stay in view */}
                            {countType === 'record' && conceptGrid && multiplesSize && !fitGrid &&
                                <div id = "graph-multiples" className = "scroll-container concept-grid" style = {{height: multiplesSize.h, width: multiplesSize.w}}>
                                    <div className = "cg-inner" style = {{width: conceptGrid.innerW}}>
                                        <div className = "cg-header-row" style = {{height: CONCEPT_HEADER_H}}>
                                            <div className = "cg-corner" style = {{width: RAIL_W, marginRight: GRID_GAP}}><p>Records</p></div>
                                            {conceptGrid.columns.map((col, ci) => (
                                                <div key = {col.id} className = {`cg-col-header ${ci > 0 ? 'divided' : ''}`}
                                                    style = {{width: col.w, marginLeft: ci > 0 ? CONCEPT_COL_GAP : 0}}>
                                                    <p className = "graph-card-title" title = {`${col.name} ${col.code}`}>
                                                        <span className = "graph-card-name">{col.name}</span>
                                                        <span className = "graph-card-code num">{col.code}</span>
                                                    </p>
                                                </div>
                                            ))}
                                        </div>
                                        {conceptGrid.bands.map(band => {
                                            const bandH = band.lines * conceptGrid.cardH + (band.lines - 1) * GRID_GAP + 2 * BAND_PAD
                                            return (
                                                <div key = {band.id} className = "cg-band" style = {{height: bandH, marginTop: BAND_CHIP_ROOM}}>
                                                    <div className = "cg-rail" style = {{width: RAIL_W, marginRight: GRID_GAP}}>
                                                        <span className = {`mult-chip level-${Math.min(band.level, 3)}`}>{band.chip}</span>
                                                        <svg id = {'rail-' + band.id} className = "mult-rail-axis" width = {RAIL_W} height = {bandH}></svg>
                                                    </div>
                                                    {conceptGrid.columns.map((col, ci) => (
                                                        <div key = {col.id} className = {`cg-cell ${ci > 0 ? 'divided' : ''}`} style = {{
                                                            width: col.w, marginLeft: ci > 0 ? CONCEPT_COL_GAP : 0, padding: `${BAND_PAD}px 0`,
                                                            gridTemplateColumns: `repeat(${col.across}, ${conceptGrid.cardW}px)`, gridAutoRows: conceptGrid.cardH, gap: `${GRID_GAP}px ${CONCEPT_CARD_GAP}px`}}>
                                                            {band.cells.get(col.id).map(card => (
                                                                <div key = {card.id} className = {`graph-card cg-card ${card.isRoot ? 'root' : ''} ${pinnedKey === card.key ? 'pinned' : ''}`}>
                                                                    <div className = "graph-card-header" style = {{height: CONCEPT_CARD_HEADER_H}} onClick = {() => expandCard(card)}>
                                                                        <p className = "graph-card-title" title = {`${card.name} ${card.code}`}>
                                                                            <span className = "graph-card-name">{card.name}</span>
                                                                            <span className = "graph-card-code num">{card.code}</span>
                                                                        </p>
                                                                        <PinButton pinned = {pinnedKey === card.key} onClick = {() => togglePin(card.key)} />
                                                                    </div>
                                                                    <svg id = {'card-svg-' + card.id} className = "graph-card-svg" width = {conceptGrid.cardW - 2} height = {conceptGrid.cardH - CONCEPT_CARD_HEADER_H - 2}></svg>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    ))}
                                                </div>
                                            )
                                        })}
                                    </div>
                                </div>}
                            {/* ZOOM TO FIT: every concept as a mini area chart (laid out by fitGrid, drawn by drawFitGrid) */}
                            {countType === 'record' && fitGrid && multiplesSize &&
                                <div id = "graph-multiples" className = "scroll-container concept-fit" style = {{height: multiplesSize.h, width: multiplesSize.w}}>
                                    <div className = "fit-inner" style = {{height: fitGrid.h, width: fitGrid.innerW}}>
                                        {magnitudeOn && fitGrid.bands.map(band => (
                                            <div key = {band.id} className = "fit-rail" style = {{top: band.top + FIT_LABEL_H, width: RAIL_W}}>
                                                <span className = {`mult-chip level-${Math.min(band.level, 3)}`}>{band.chip}</span>
                                                <span className = "fit-range num" id = {'fit-range-' + band.id}></span>
                                            </div>
                                        ))}
                                        {!magnitudeOn && fitGrid.bands.map(band => (
                                            <span key = {band.id} className = "fit-range fit-range-corner num" id = {'fit-range-' + band.id}></span>
                                        ))}
                                        {fitGrid.labels.map(l => (
                                            <p key = {l.id} className = "fit-label" title = {l.title}
                                                style = {{left: fitGrid.railW + l.x, top: l.y, width: Math.max(0, l.w), height: FIT_LABEL_H}}>{l.text}</p>
                                        ))}
                                        {fitGrid.cards.map(card => (
                                            <div key = {card.id} className = {`graph-card cg-card fit-card ${card.isRoot ? 'root' : ''} ${pinnedKey === card.key ? 'pinned' : ''}`}
                                                style = {{left: fitGrid.railW + card.x, top: card.y, width: fitGrid.cw, height: fitGrid.ch}}>
                                                <svg id = {'card-svg-' + card.id} className = "graph-card-svg" width = {fitGrid.cw - 2} height = {fitGrid.ch - 2}></svg>
                                                <PinButton pinned = {pinnedKey === card.key} onClick = {() => togglePin(card.key)} />
                                            </div>
                                        ))}
                                    </div>
                                </div>}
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