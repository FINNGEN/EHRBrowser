import { useEffect, useRef, useState } from "react";
import * as d3 from "d3";
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faX } from '@fortawesome/free-solid-svg-icons'

// Time range filter: a title row ("Time range" + editable start/end years + clear button) above a slider.
// A selection [lo, hi] is in year boundaries: dragging from the start of 1998 to the start of 2007 gives [1998, 2007].
// No selection (null) means the full range, i.e. no filter.
function YearFilter({ minYear, maxYear, yearSelection, setYearSelection, width = 600, resetZoom }) {
  const svgRef = useRef();
  const chartRef = useRef(null);
  const setYearSelectionRef = useRef(setYearSelection);
  setYearSelectionRef.current = setYearSelection;
  const resetZoomRef = useRef(resetZoom);
  resetZoomRef.current = resetZoom;

  const height = 44;
  const trackY = 10;       // centre line of the track
  const handleRadius = 7;

  const active = !!yearSelection;
  const [startText, setStartText] = useState('');
  const [endText, setEndText] = useState('');

  // keep the inputs in sync with the selection (full range while there's no filter)
  useEffect(() => {
    const [lo, hi] = yearSelection || [minYear, maxYear];
    setStartText(lo != null ? String(lo) : '');
    setEndText(hi != null ? String(hi) : '');
  }, [yearSelection, minYear, maxYear]);

  // apply a range: the full range turns the filter off
  function applyRange(lo, hi) {
    if (lo === minYear && hi === maxYear) {
      setYearSelectionRef.current(null);
      resetZoomRef.current?.();
    } else {
      setYearSelectionRef.current([lo, hi]);
    }
  }

  // typed years: commit on Enter / blur; clamp to the data, swap if reversed, ignore anything that isn't a year
  function commitInputs() {
    const [curLo, curHi] = yearSelection || [minYear, maxYear];
    const parse = (text, fallback) => /^\d{4}$/.test(text.trim()) ? Number(text.trim()) : fallback;
    const clamp = y => Math.max(minYear, Math.min(maxYear, y));
    let lo = clamp(parse(startText, curLo));
    let hi = clamp(parse(endText, curHi));
    if (lo > hi) [lo, hi] = [hi, lo];
    if (lo === hi) {                       // keep at least one year
      if (hi < maxYear) hi += 1;
      else lo -= 1;
    }
    setStartText(String(lo));
    setEndText(String(hi));
    if (lo !== curLo || hi !== curHi) applyRange(lo, hi);
  }
  function onInputKeyDown(e) {
    if (e.key === 'Enter') e.currentTarget.blur();
    if (e.key === 'Escape') {
      const [lo, hi] = yearSelection || [minYear, maxYear];
      setStartText(String(lo));
      setEndText(String(hi));
      e.currentTarget.dataset.cancel = '1';
      e.currentTarget.blur();
    }
  }
  function onInputBlur(e) {
    if (e.currentTarget.dataset.cancel) { delete e.currentTarget.dataset.cancel; return; }
    commitInputs();
  }

  useEffect(() => {
    if (
      minYear == null || maxYear == null ||
      !Number.isFinite(minYear) || !Number.isFinite(maxYear) ||
      maxYear <= minYear
    ) {
      return;
    }

    const margin = { top: 0, right: 14, bottom: 0, left: 14 };
    const innerWidth = width - margin.left - margin.right;

    const svg = d3.select(svgRef.current);
    svg.selectAll("*").remove();
    svg.style('overflow', 'visible');

    const shadowId = "year-filter-shadow";
    svg.append("defs").append("filter")
      .attr("id", shadowId)
      .attr("x", "-50%").attr("y", "-50%").attr("width", "200%").attr("height", "200%")
      .append("feDropShadow")
      .attr("dx", 0).attr("dy", 1).attr("stdDeviation", 1)
      .attr("flood-color", "#10122a").attr("flood-opacity", 0.1);

    const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);
    const x = d3.scaleLinear().domain([minYear, maxYear]).range([0, innerWidth]).clamp(true);
    const years = d3.range(minYear, maxYear + 1);

    // thin track
    g.append("rect")
      .attr("class", "year-track")
      .attr("x", 0)
      .attr("y", trackY - 4)
      .attr("width", innerWidth)
      .attr("height", 8)          // 8px track (was 6)
      .attr("rx", 4)
      .attr("fill", "#dddde2");   // same grey as the unselected filter bars

    // a tick under every year, a label every few years (dark inside the selection)
    const maxLabels = Math.max(2, Math.floor(innerWidth / 55));
    const labelStep = Math.max(1, Math.ceil((maxYear - minYear) / maxLabels));
    const isLabelled = y => (y - minYear) % labelStep === 0;
    g.append("g")
      .attr("class", "ticks")
      .selectAll(".tick-mark")
      .data(years)
      .join("line")
      .classed("tick-mark", true)
      .attr("x1", d => x(d))
      .attr("x2", d => x(d))
      .attr("y1", trackY + 9)
      .attr("y2", d => trackY + (isLabelled(d) ? 15 : 13))
      .attr("stroke", "#ccccd1")
      .attr("stroke-width", 1);
    const labels = g.append("g")
      .attr("class", "labels")
      .selectAll(".year-label")
      .data(years.filter(isLabelled))
      .join("text")
      .classed("year-label num", true)
      .attr("x", d => x(d))
      .attr("y", trackY + 27)
      .attr("text-anchor", "middle")
      .attr("font-size", 10)
      .text(d => d);

    // selected range: a white segment with a thin border
    const highlight = g.append("rect")
      .attr("class", "selection-highlight")
      .attr("y", trackY - 4)
      .attr("height", 8)
      .attr("rx", 4)
      .attr("fill", "white")
      .attr("stroke", "#e4e4e7")
      .attr("stroke-width", 1)
      .style("pointer-events", "none");

    const hitArea = g.append("rect")
      .attr("class", "hit-area")
      .attr("x", 0)
      .attr("y", trackY - 10)
      .attr("width", innerWidth)
      .attr("height", 20)
      .attr("fill", "transparent")
      .style("cursor", "pointer");

    const handleGroup = g.append("g").attr("class", "handles");
    const makeHandle = cls => handleGroup.append("circle")
      .attr("class", `handle ${cls}`)
      .attr("r", handleRadius)
      .attr("cy", trackY)
      .attr("fill", "white")
      .attr("stroke", "#a1a1aa")   // same border as the selected pie slice
      .attr("stroke-width", 1)
      .attr("filter", `url(#${shadowId})`)
      .style("cursor", "ew-resize");
    const startHandle = makeHandle("handle-start");
    const endHandle = makeHandle("handle-end");

    const clampSegment = (year) => Math.max(minYear, Math.min(maxYear - 1, year));
    const clampBoundary = (year) => Math.max(minYear, Math.min(maxYear, year));

    // filtered = false (no filter): every label stays grey; inside the selection labels turn dark
    function updateVisuals(lo, hi, filtered = true) {
      highlight
        .attr("x", x(lo))
        .attr("width", Math.max(0, x(hi) - x(lo)));
      startHandle.attr("cx", x(lo));
      endHandle.attr("cx", x(hi));
      labels
        .attr("fill", d => filtered && d >= lo && d <= hi ? "#1d1d23" : "#565867")
        .attr("font-weight", 400);
    }

    const selectionRef = { current: yearSelection || null };

    let dragState = null;
    hitArea.call(
      d3.drag()
        .on("start", (event) => {
          const [mx] = d3.pointer(event, g.node());
          const seg = clampSegment(Math.floor(x.invert(mx)));
          dragState = { anchor: seg, current: seg };
          updateVisuals(seg, seg + 1);
        })
        .on("drag", (event) => {
          if (!dragState) return;
          const [mx] = d3.pointer(event, g.node());
          dragState.current = clampSegment(Math.floor(x.invert(mx)));
          const lo = Math.min(dragState.anchor, dragState.current);
          const hi = Math.max(dragState.anchor, dragState.current) + 1;
          updateVisuals(lo, hi);
        })
        .on("end", () => {
          if (!dragState) return;
          const lo = Math.min(dragState.anchor, dragState.current);
          const hi = Math.max(dragState.anchor, dragState.current) + 1;
          dragState = null;
          selectionRef.current = [lo, hi];
          if (lo === minYear && hi === maxYear) {
            setYearSelectionRef.current(null);
            resetZoomRef.current?.();
          } else {
            setYearSelectionRef.current([lo, hi]);
          }
        })
    );

    function attachHandleDrag(handle, which) {
      handle.call(
        d3.drag().on("drag", (event) => {
          const [mx] = d3.pointer(event, g.node());
          const year = clampBoundary(Math.round(x.invert(mx)));
          let [lo, hi] = selectionRef.current || [minYear, maxYear];
          if (which === "start") lo = Math.min(year, hi - 1);
          else hi = Math.max(year, lo + 1);
          selectionRef.current = [lo, hi];
          updateVisuals(lo, hi);
        }).on("end", () => {
          if (!selectionRef.current) return;
          const [lo, hi] = selectionRef.current;
          if (lo === minYear && hi === maxYear) {
            setYearSelectionRef.current(null);
            resetZoomRef.current?.();
          } else {
            setYearSelectionRef.current(selectionRef.current);
          }
        })
      );
    }
    attachHandleDrag(startHandle, "start");
    attachHandleDrag(endHandle, "end");

    if (selectionRef.current) updateVisuals(selectionRef.current[0], selectionRef.current[1]);
    else updateVisuals(minYear, maxYear, false);

    chartRef.current = { updateVisuals, selectionRef };

    return () => {
      svg.selectAll("*").remove();
      chartRef.current = null;
    };
  }, [minYear, maxYear, width]);

  useEffect(() => {
    const c = chartRef.current;
    if (!c) return;
    if (yearSelection) {
      c.selectionRef.current = yearSelection;
      c.updateVisuals(yearSelection[0], yearSelection[1]);
    } else {
      c.selectionRef.current = null;
      c.updateVisuals(minYear, maxYear, false);
    }
  }, [yearSelection, minYear, maxYear]);

  return (
    <div className="year-filter-inner">
      <div className="year-title-row">
        <p className={`year-title ${active ? 'active' : ''}`}>Time range</p>
        <div className={`year-inputs ${active ? 'active' : ''}`}>
          <input className="year-input num" aria-label="Start year" inputMode="numeric" maxLength={4}
            value={startText} onChange={e => setStartText(e.target.value)}
            onKeyDown={onInputKeyDown} onBlur={onInputBlur} onFocus={e => e.target.select()} />
          <span className="year-dash">–</span>
          <input className="year-input num" aria-label="End year" inputMode="numeric" maxLength={4}
            value={endText} onChange={e => setEndText(e.target.value)}
            onKeyDown={onInputKeyDown} onBlur={onInputBlur} onFocus={e => e.target.select()} />
          {active && <span className="year-clear btn" role="button" aria-label="Clear time range" title="Clear time range"
            onClick={() => resetZoomRef.current?.()}><FontAwesomeIcon icon={faX} /></span>}
        </div>
      </div>
      <svg ref={svgRef} width={width} height={height} />
    </div>
  );
}

export default YearFilter;
