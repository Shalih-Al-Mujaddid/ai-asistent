const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('rey',{
  call:(n,a)=>ipcRenderer.invoke('rey',n,a),
  on:f=>ipcRenderer.on('rey',(e,m)=>f(m)),\n  onAuth:f=>ipcRenderer.on('rey-auth',(e,url)=>f(url))
});
