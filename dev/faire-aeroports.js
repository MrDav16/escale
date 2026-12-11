const fs=require('fs');
const src=process.argv[2], out=process.argv[3];
const txt=fs.readFileSync(src,'utf8').split('\n');
function parse(l){ const r=[]; let c='',q=false; for(const ch of l){ if(ch==='"'){q=!q;continue;} if(ch===','&&!q){r.push(c);c='';continue;} c+=ch;} r.push(c); return r; }
const h=parse(txt[0]); const ix=n=>h.indexOf(n);
const rows=[];
for(const l of txt.slice(1)){ if(!l.trim()) continue; const r=parse(l);
  const type=r[ix('type')], iata=r[ix('iata_code')], sched=r[ix('scheduled_service')];
  if(!/^[A-Z]{3}$/.test(iata)||sched!=='yes'||!(type==='large_airport'||type==='medium_airport')) continue;
  rows.push([iata, r[ix('name')].replace(/ (International )?Airport$/,'').trim(), r[ix('municipality')], r[ix('iso_country')], +(+r[ix('latitude_deg')]).toFixed(3), +(+r[ix('longitude_deg')]).toFixed(3), type==='large_airport'?1:0]);
}
fs.writeFileSync(out, '/* Aéroports avec vols réguliers (OurAirports, domaine public) : [code, nom, ville, pays, lat, lon, grand] */\nconst AEROPORTS = '+JSON.stringify(rows)+';\n');
console.log(rows.length, 'aéroports', fs.statSync(out).size, 'octets');
