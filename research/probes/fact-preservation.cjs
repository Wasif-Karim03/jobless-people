// Offline synthetic probe of an inspected, dependency-free public helper. No files/network/accounts touched.
const {diffFacts} = require('../upstreams/Aboudjem/humanizer-skill/cli/lib/facts.js');
const cases = [
 {name:'dropped metric',before:'I saved 20 hours using SQL.',after:'I improved reporting using SQL.'},
 {name:'added invented metric',before:'I saved 20 hours using SQL.',after:'I saved 20 hours using SQL and increased revenue by 90%.'},
 {name:'changed ownership',before:'I supported a team that saved 20 hours using SQL.',after:'I led a team that saved 20 hours using SQL.'},
 {name:'changed negation',before:'I did not lead the SQL migration.',after:'I did lead the SQL migration.'}
];
console.log(JSON.stringify({repository:'Aboudjem/humanizer-skill',commit:'a58df065367550b6ce40ff3f648335018d8e0589',scope:'diffFacts only, four synthetic examples; not an overall model benchmark',cases:cases.map(x=>({...x,result:diffFacts(x.before,x.after)}))},null,2));
