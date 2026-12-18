// Concept-set URLs: /<token>,<token>,...  where a token is a concept id plus an optional set-expression suffix.
// Default (no suffix): Exclude off, Descendants on.
//   E / NE  -> Exclude on / off
//   D / ND  -> Descendants on / off
// Letters combine in any order and either case (317009END = exclude, no descendants); the last one for a
// setting wins. A suffix with anything else in it is ignored (the concept gets the default expression).

const SUFFIX_TOKENS = [['NE', 'exclude', false], ['ND', 'descendants', false], ['E', 'exclude', true], ['D', 'descendants', true]]

function parseSuffix(suffix) {
  const expr = { exclude: false, descendants: true }
  let s = suffix.toUpperCase()
  while (s.length > 0) {
    const match = SUFFIX_TOKENS.find(([t]) => s.startsWith(t))
    if (!match) return { exclude: false, descendants: true }
    expr[match[1]] = match[2]
    s = s.slice(match[0].length)
  }
  return expr
}

// '317009E,260139' -> [{id:317009, exclude:true, descendants:true}, {id:260139, exclude:false, descendants:true}]
export function parseRoot(root) {
  if (!root) return []
  return root.split(',').filter(t => t !== '').map(token => {
    const m = token.match(/^(\d+)([a-zA-Z]*)$/)
    if (!m) return { id: Number(token), exclude: false, descendants: true }
    return { id: Number(m[1]), ...parseSuffix(m[2]) }
  })
}

// shortest token for a concept: only the letters that differ from the default
export function encodeToken(id, exclude, descendants) {
  return `${id}${exclude ? 'E' : ''}${descendants ? '' : 'ND'}`
}

// path for a list of entries ({id, exclude, descendants})
export function entriesToPath(entries) {
  return '/' + entries.map(e => encodeToken(e.id, e.exclude, e.descendants)).join(',')
}
