const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('rey',{
  call:(n,a)=>ipcRenderer.invoke('rey',n,a),
  on:f=>ipcRenderer.on('rey',(e,m)=>f(m)),\n  onTerminalCommand:f=>ipcRenderer.on('rey-terminal-command',(e,p)=>f(p)),\n  terminalResult:p=>ipcRenderer.send('rey-terminal-result',p),
  onAuth:f=>ipcRenderer.on('rey-auth',(e,url)=>f(url))
});
