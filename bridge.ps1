$ErrorActionPreference='Stop'
[Console]::InputEncoding=New-Object System.Text.UTF8Encoding($false)
[Console]::OutputEncoding=New-Object System.Text.UTF8Encoding($false)
Add-Type -ReferencedAssemblies System.Windows.Forms -TypeDefinition @"
using System;
using System.Text;
using System.Windows.Forms;
using System.Runtime.InteropServices;
public class MonitorWindow:NativeWindow{
 [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern IntPtr FindWindow(string c,string s);
 [DllImport("user32.dll")] static extern IntPtr SendMessageTimeout(IntPtr w,int m,IntPtr a,IntPtr b,int flags,int timeout,out IntPtr result);
 [StructLayout(LayoutKind.Sequential)] struct Copy { public IntPtr tag; public int length; public IntPtr data; }
 string file;
 IntPtr target;
 public MonitorWindow(){CreateHandle(new CreateParams());}
 protected override void WndProc(ref Message m){
 if(m.Msg==74 && target!=IntPtr.Zero){
 var d=(Copy)Marshal.PtrToStructure(m.LParam,typeof(Copy));
 if(d.length>0 && d.length<131072){byte[] b=new byte[d.length];Marshal.Copy(d.data,b,0,d.length);file=Encoding.UTF8.GetString(b).TrimEnd('\0');}
 m.Result=(IntPtr)1;return;
 }
 base.WndProc(ref m);}
 long Ask(int code,IntPtr arg){IntPtr r;SendMessageTimeout(target,1024,(IntPtr)code,arg,2,350,out r);return r.ToInt64();}
 public string Poll(string command){
 target=FindWindow("PotPlayer64",null);if(target==IntPtr.Zero)target=FindWindow("PotPlayer",null);
 if(target==IntPtr.Zero)return "closed";
 file=""; Ask(0x6020,Handle);Application.DoEvents();
 if(command.StartsWith("seek|")){
 string[] parts=command.Split('|'); int ms;
 if(parts.Length==3 && Int32.TryParse(parts[1],out ms) && ms>=0 && ms<Ask(0x5002,IntPtr.Zero) && String.Equals(parts[2],file,StringComparison.OrdinalIgnoreCase)) Ask(0x5005,(IntPtr)ms);
}
return Ask(0x5006,IntPtr.Zero)+"|"+Ask(0x5004,IntPtr.Zero)+"|"+Ask(0x5002,IntPtr.Zero)+"|"+file;
 }
}
"@
$monitor=New-Object MonitorWindow
while($null -ne ($line=[Console]::ReadLine())){[Console]::WriteLine($monitor.Poll($line))}
