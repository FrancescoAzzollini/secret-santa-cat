using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;

public class SpriteMaker {
  class Pic {
    public int W, H, St;
    public byte[] B;
  }

  static Pic Load(string path) {
    using (var src = new Bitmap(path))
    using (var bmp = new Bitmap(src.Width, src.Height, PixelFormat.Format32bppArgb)) {
      using (var g = Graphics.FromImage(bmp)) g.DrawImage(src, 0, 0, src.Width, src.Height);
      var data = bmp.LockBits(new Rectangle(0, 0, bmp.Width, bmp.Height), ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
      var pic = new Pic { W = bmp.Width, H = bmp.Height, St = data.Stride, B = new byte[data.Stride * bmp.Height] };
      Marshal.Copy(data.Scan0, pic.B, 0, pic.B.Length);
      bmp.UnlockBits(data);
      return pic;
    }
  }

  static bool Green(byte[] b, int i) {
    int bl = b[i], g = b[i + 1], r = b[i + 2];
    return g > 120 && g > r + 45 && g > bl + 45;
  }

  static byte[] Mask(Pic p) {
    var m = new byte[p.W * p.H];
    for (int y = 0; y < p.H; y++)
      for (int x = 0; x < p.W; x++)
        if (!Green(p.B, y * p.St + x * 4)) m[y * p.W + x] = 1;
    for (int pass = 0; pass < 2; pass++) {
      var t = (byte[])m.Clone();
      for (int y = 1; y < p.H - 1; y++)
        for (int x = 1; x < p.W - 1; x++) {
          int k = y * p.W + x;
          if (m[k] == 0) continue;
          if (m[k - 1] == 0 || m[k + 1] == 0 || m[k - p.W] == 0 || m[k + p.W] == 0) {
            int i = y * p.St + x * 4;
            int bl = p.B[i], g = p.B[i + 1], r = p.B[i + 2];
            if (g > r + 10 && g > bl + 10) t[k] = 0;
          }
        }
      m = t;
    }
    return m;
  }

  static void Save(Pic p, byte[] m, int x0, int y0, int x1, int y1, string dest) {
    int w = x1 - x0 + 1, h = y1 - y0 + 1;
    using (var bmp = new Bitmap(w, h, PixelFormat.Format32bppArgb)) {
      var d = bmp.LockBits(new Rectangle(0, 0, w, h), ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
      var o = new byte[d.Stride * h];
      for (int y = 0; y < h; y++)
        for (int x = 0; x < w; x++) {
          int sx = x + x0, sy = y + y0;
          if (m[sy * p.W + sx] == 0) continue;
          int i = sy * p.St + sx * 4;
          int oi = y * d.Stride + x * 4;
          int bl = p.B[i], g = p.B[i + 1], r = p.B[i + 2];
          int cap = Math.Max(r, bl);
          if (g > cap) g = cap;
          o[oi] = (byte)bl;
          o[oi + 1] = (byte)g;
          o[oi + 2] = (byte)r;
          o[oi + 3] = 255;
        }
      Marshal.Copy(o, 0, d.Scan0, o.Length);
      bmp.UnlockBits(d);
      bmp.Save(dest, ImageFormat.Png);
      Console.WriteLine(dest + " " + w + "x" + h);
    }
  }

  static void Bounds(byte[] m, int W, int x0, int x1, int H, out int bx0, out int by0, out int bx1, out int by1) {
    bx0 = x1; by0 = H; bx1 = x0; by1 = 0;
    for (int y = 0; y < H; y++)
      for (int x = x0; x <= x1; x++) {
        if (m[y * W + x] == 0) continue;
        if (x < bx0) bx0 = x;
        if (x > bx1) bx1 = x;
        if (y < by0) by0 = y;
        if (y > by1) by1 = y;
      }
  }

  static List<int[]> Columns(byte[] m, int W, int H) {
    var cols = new List<int[]>();
    int start = -1;
    for (int x = 0; x < W; x++) {
      int count = 0;
      for (int y = 0; y < H; y++) if (m[y * W + x] != 0) count++;
      bool on = count > H / 50;
      if (on && start < 0) start = x;
      if (!on && start >= 0) {
        if (x - start > W / 20) cols.Add(new[] { start, x - 1 });
        start = -1;
      }
    }
    if (start >= 0) cols.Add(new[] { start, W - 1 });
    return cols;
  }

  public static void Main(string[] args) {
    string assets = args[0];
    string outDir = args[1];
    Directory.CreateDirectory(outDir);

    var jumpers = Load(Path.Combine(assets, "jumpers.jpg"));
    var jm = Mask(jumpers);
    var cols = Columns(jm, jumpers.W, jumpers.H);
    for (int n = 0; n < cols.Count; n++) {
      int bx0, by0, bx1, by1;
      Bounds(jm, jumpers.W, cols[n][0], cols[n][1], jumpers.H, out bx0, out by0, out bx1, out by1);
      Save(jumpers, jm, bx0, by0, bx1, by1, Path.Combine(outDir, "jumper-" + (n + 1) + ".png"));
    }

    var paws = Load(Path.Combine(assets, "paws.jpg"));
    var pm = Mask(paws);
    var pc = Columns(pm, paws.W, paws.H);
    {
      int bx0, by0, bx1, by1;
      Bounds(pm, paws.W, pc[0][0], pc[0][1], paws.H, out bx0, out by0, out bx1, out by1);
      Save(paws, pm, bx0, by0, bx1, by1, Path.Combine(outDir, "paw-rest.png"));
    }

    var hat = Load(Path.Combine(assets, "hat.jpg"));
    var hm = Mask(hat);
    {
      int bx0, by0, bx1, by1;
      Bounds(hm, hat.W, 0, hat.W - 1, hat.H, out bx0, out by0, out bx1, out by1);
      Save(hat, hm, bx0, by0, bx1, by1, Path.Combine(outDir, "hat.png"));
    }

    var flip = Load(Path.Combine(assets, "paw-flip.jpg"));
    var fm = Mask(flip);
    var fc = Columns(fm, flip.W, flip.H);
    {
      int bx0, by0, bx1, by1;
      Bounds(fm, flip.W, fc[0][0], fc[0][1], flip.H, out bx0, out by0, out bx1, out by1);
      Save(flip, fm, bx0, by0, bx1, by1, Path.Combine(outDir, "paw-flip.png"));
    }
  }
}
