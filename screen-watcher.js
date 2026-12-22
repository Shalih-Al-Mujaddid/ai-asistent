const {desktopCapturer}=require('electron');
const {ps}=require('./media-controller');
let enabled=true;
const script=`[Console]::OutputEncoding=[Text.Encoding]::UTF8
Add-Type -Name W -Namespace R -MemberDefinition '[DllImport("user32.dll")] public static extern System.IntPtr GetForegroundWindow(); [DllImport("user32.dll",CharSet=CharSet.Unicode)] public static extern int GetWindowText(System.IntPtr h,System.Text.StringBuilder s,int n);'
$s=New-Object Text.StringBuilder 512;[void][R.W]::GetWindowText([R.W]::GetForegroundWindow(),$s,512);$s.ToString()`;
module.exports={
  setEnabled:v=>{enabled=v;},
  activeTitle:async()=>enabled?ps(script).catch(()=>''):'',
  async capture(){
    if(!enabled)return null;
    const [s]=await desktopCapturer.getSources({types:['screen'],thumbnailSize:{width:1600,height:900}});
    return s.thumbnail.toJPEG(75).toString('base64');
  }
};
