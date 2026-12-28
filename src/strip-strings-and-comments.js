// Blank out string/comment noise BUT keep the code inside template-literal ${...}
// interpolations -- those hold live identifier references (a moved function that only
// calls its dependency from inside a `${dep(x)}` must still be seen to reference `dep`).
function stripStringsAndComments(code) {
  let out = code
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:/])\/\/[^\n]*/g, '$1 ');
  out = out.replace(/`(?:\\.|\$\{(?:[^{}]|\{[^{}]*\})*\}|[^`\\])*`/g, (lit) => {
    const inners = [];
    lit.replace(/\$\{((?:[^{}]|\{[^{}]*\})*)\}/g, (_, expr) => { inners.push(expr); return ''; });
    return ` ${inners.join(' ')} `;
  });
  return out
    .replace(/'(?:\\.|[^'\\\n])*'/g, ' ')
    .replace(/"(?:\\.|[^"\\\n])*"/g, ' ');
}

module.exports = { stripStringsAndComments };
