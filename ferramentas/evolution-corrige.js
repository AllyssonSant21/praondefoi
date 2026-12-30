const fs=require('fs'),d=process.argv[2]||'/evolution/node_modules/baileys/lib/Socket/';
const t=[['socket.js',/(tag: 'link_code_pairing_nonce',\s*attrs: \{\},\s*content: )'0'/,'$1Buffer.from([0])'],
['socket.js',/if \(!creds\.me\) \{/,'if (!creds.me || (creds.pairingCode && !creds.account && !creds.signalIdentities?.length)) {'],
['messages-recv.js',/(const linkCodeCompanionReg = getBinaryNodeChild\(node, 'link_code_companion_reg'\);)(?!\s*if)/,"$1\n if (linkCodeCompanionReg?.attrs.stage !== 'primary_hello') break;"]];
let n=0;for(const[f,a,b]of t){const s=fs.readFileSync(d+f,'utf8');if(a.test(s)){fs.writeFileSync(d+f,s.replace(a,b));n++}}
console.log('correcoes aplicadas:',n,'de 3');
