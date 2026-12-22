const text=process.argv.slice(2).join(' ').trim();
if(!text){console.error('Contoh: npm run control -- "oi buka spotify"');process.exit(1);}
(async()=>{try{const r=await fetch('http://127.0.0.1:47831/command',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text})});const data=await r.json();if(!r.ok||!data.ok)throw new Error(data.error||'Perintah gagal');console.log('UY > '+data.result);}catch(e){console.error('Terminal Control:',e.message);console.error('Pastikan aplikasi desktop sudah dibuka dengan: npm start');process.exit(1);}})();
