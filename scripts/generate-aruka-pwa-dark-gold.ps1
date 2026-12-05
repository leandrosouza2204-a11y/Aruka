Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @"
using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
public static class ArukaGoldIcon {
 public static void Generate(string source, string output, int size, bool maskable) {
  using (var original = new Bitmap(source)) {
   int minX=original.Width,minY=original.Height,maxX=0,maxY=0;
   for(int y=original.Height/8;y<original.Height*7/8;y++) for(int x=original.Width/8;x<original.Width*7/8;x++) { var c=original.GetPixel(x,y); if(c.B>110 && c.G>55 && c.R<85) { minX=Math.Min(minX,x);maxX=Math.Max(maxX,x);minY=Math.Min(minY,y);maxY=Math.Max(maxY,y); } }
   if(maxX<=minX || maxY<=minY) throw new Exception("Official mark isolation failed");
   using(var mark=new Bitmap(maxX-minX+1,maxY-minY+1,PixelFormat.Format32bppArgb)) {
    for(int y=0;y<mark.Height;y++) for(int x=0;x<mark.Width;x++) {var c=original.GetPixel(x+minX,y+minY); double a=Math.Max(0,Math.Min(1,(c.G-25)/35.0)); if(c.B<80 || c.R>100)a=0;mark.SetPixel(x,y,Color.FromArgb((int)(255*a),232,184,90));}
    using(var result=new Bitmap(size,size,PixelFormat.Format24bppRgb)) using(var g=Graphics.FromImage(result)) {g.Clear(Color.FromArgb(13,18,26));g.InterpolationMode=InterpolationMode.HighQualityBicubic;g.SmoothingMode=SmoothingMode.HighQuality;g.PixelOffsetMode=PixelOffsetMode.HighQuality;float limit=size*(maskable?0.52f:0.70f);float scale=Math.Min(limit/mark.Width,limit/mark.Height);float w=mark.Width*scale,h=mark.Height*scale;g.DrawImage(mark,(size-w)/2,(size-h)/2,w,h);result.Save(output,ImageFormat.Png);}
   }
  }
 }
}
"@ -ReferencedAssemblies System.Drawing
$source=(Resolve-Path 'branding/app/app-icon/app-icon-1024.png').Path
$jobs=@(@('public/pwa/icon-192.png',192,$false),@('public/pwa/icon-512.png',512,$false),@('public/pwa/maskable-icon-192.png',192,$true),@('public/pwa/maskable-icon-512.png',512,$true),@('public/pwa/apple-touch-icon.png',180,$false),@('public/favicon.png',48,$false),@('public/app-icon-1024.png',1024,$false))
foreach($job in $jobs){[ArukaGoldIcon]::Generate($source,(Join-Path (Get-Location) $job[0]),$job[1],$job[2])}
$encoded=[Convert]::ToBase64String([IO.File]::ReadAllBytes((Resolve-Path 'public/pwa/icon-192.png')))
[IO.File]::WriteAllText((Resolve-Path 'public/favicon.svg'),"<svg xmlns=`"http://www.w3.org/2000/svg`" viewBox=`"0 0 192 192`"><image width=`"192`" height=`"192`" href=`"data:image/png;base64,$encoded`"/></svg>",[Text.UTF8Encoding]::new($false))
