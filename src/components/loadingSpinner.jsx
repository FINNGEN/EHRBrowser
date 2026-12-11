import React, { useEffect, useState } from 'react';

// How long a load can take before the spinner appears: anything quicker would only flash it.
export const LOADER_DELAY = 400

// The purple grid spinner with its text underneath, shown only once it has been mounted for LOADER_DELAY ms.
// The white loading area around it (page overlay, graph area) still appears straight away, so nothing
// half-drawn shows through in the meantime.
function LoadingSpinner({ text, textId }) {
    const [visible, setVisible] = useState(false)
    useEffect(() => {
        const t = setTimeout(() => setVisible(true), LOADER_DELAY)
        return () => clearTimeout(t)
    }, [])
    if (!visible) return null
    return (
        <>
            <div id = "loading-animation" className = "lds-grid" style = {{visibility: 'visible'}}><div></div><div></div><div></div><div></div><div></div><div></div><div></div><div></div><div></div></div>
            <p id = {textId}>{text}</p>
        </>
    )
}

export default LoadingSpinner
