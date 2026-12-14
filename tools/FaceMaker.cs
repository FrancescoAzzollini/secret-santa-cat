using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;

public class FaceMaker {
  static bool IsBg(int r, int g, int b) {
    return r >= 228 && g >= 228 && b >= 228 && Math.Abs(r - g) < 22 && Math.Abs(r - b) < 22;
  }

  static bool IsLooseBg(int r, int g, int b) {
    int mn = Math.Min(r, Math.Min(g, b));
    int mx = Math.Max(r, Math.Max(g, b));
    return mn >= 212 && mx - mn < 30;
  }

  static bool IsShadowSkin(int r, int g, int b) {
    if (r < 95 || r > 200) return false;
    if (r < g + 6 || r < b + 12) return false;
    return r - b < 120 && g > b;
  }

  static bool IsSkin(int r, int g, int b) {
    if (r < 150 || g < 100 || b < 75) return false;
    if (r < g + 8 || r < b + 15) return false;
    if (r - g > 85 || r - b > 110) return false;
    if (g - b > 55) return false;
    return true;
  }

  static int Pix(byte[] bytes, int st, int x, int y, int c) {
    return bytes[y * st + x * 4 + c];
  }

  static bool SkinAt(byte[] bytes, int st, int x, int y) {
    return IsSkin(Pix(bytes, st, x, y, 2), Pix(bytes, st, x, y, 1), Pix(bytes, st, x, y, 0));
  }

  // Width of the skin region that contains the middle of the picture.
  // Side hair and shoulders outside that region are ignored.
  static int FaceSpan(byte[] bytes, int w, int st, int y, out int left, out int right) {
    left = -1;
    right = -1;
    int cx = w / 2;
    if (!SkinAt(bytes, st, cx, y)) {
      bool found = false;
      for (int d = 1; d < w / 8; d++) {
        if (cx - d > 0 && SkinAt(bytes, st, cx - d, y)) { cx -= d; found = true; break; }
        if (cx + d < w && SkinAt(bytes, st, cx + d, y)) { cx += d; found = true; break; }
      }
      if (!found) return 0;
    }
    int gap = 0;
    left = cx;
    for (int x = cx; x >= (int)(w * 0.06); x--) {
      if (SkinAt(bytes, st, x, y)) { left = x; gap = 0; }
      else {
        gap++;
        if (gap > 12) break;
      }
    }
    gap = 0;
    right = cx;
    for (int x = cx; x < (int)(w * 0.94); x++) {
      if (SkinAt(bytes, st, x, y)) { right = x; gap = 0; }
      else {
        gap++;
        if (gap > 12) break;
      }
    }
    return Math.Max(0, right - left);
  }

  static Bitmap LoadScaled(string path, int width) {
    using (var img = Image.FromFile(path)) {
      int height = Math.Max(1, (int)Math.Round(img.Height * (width / (double)img.Width)));
      var bmp = new Bitmap(width, height, PixelFormat.Format32bppArgb);
      using (var g = Graphics.FromImage(bmp)) {
        g.InterpolationMode = InterpolationMode.HighQualityBicubic;
        g.DrawImage(img, 0, 0, width, height);
      }
      return bmp;
    }
  }

  class Shot {
    public byte[] Bytes;
    public int W, H, Stride;
    public int Top, Bottom, Left, Right, Cx, CheekW;
  }

  // Bottom of the chin in each 1024px original, read off the photos by hand.
  static readonly System.Collections.Generic.Dictionary<int, int> ChinAt1024 =
    new System.Collections.Generic.Dictionary<int, int> {
      {94178, 642}, {94168, 642}, {94179, 692}, {94169, 692},
      {94180, 722}, {94170, 722}, {94181, 666}, {94171, 658},
      {94182, 682}, {94172, 682}, {94183, 738}, {94173, 738},
      {94186, 668}, {94176, 668}, {94184, 692}, {94174, 692},
      {94185, 718}, {94175, 718}, {94187, 772}, {94177, 762},
      {94188, 662}, {94189, 652}, {94190, 758}, {94191, 758}
    };

  // Whose hair hangs past the chin, in roster order.
  static readonly bool[] LongHair = { true, false, true, true, false, true, false, true, false, false, true, false };

  // Where long hair ends in the 1024px original; 0 keeps a short fringe below the chin.
  static readonly int[] HairEnd1024 = { 850, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 };

  static Shot Analyze(string path, int id) {
    var bmp = LoadScaled(path, 640);
    var rect = new Rectangle(0, 0, bmp.Width, bmp.Height);
    var data = bmp.LockBits(rect, ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
    int n = data.Stride * bmp.Height;
    var bytes = new byte[n];
    Marshal.Copy(data.Scan0, bytes, 0, n);
    bmp.UnlockBits(data);
    bmp.Dispose();

    int w = data.Width, h = data.Height, st = data.Stride;
    int cheekY = (int)(h * 0.38);
    int cheekW = 0;
    int cheekL = w / 2;
    int cheekR = w / 2;
    int yFirst = cheekY, yLast = cheekY;
    int y0 = (int)(h * 0.18);
    int y1 = (int)(h * 0.52);
    for (int y = y0; y <= y1; y++) {
      int l, r;
      int span = FaceSpan(bytes, w, st, y, out l, out r);
      if (span > cheekW) {
        cheekW = span;
        yFirst = y;
        yLast = y;
        cheekL = l;
        cheekR = r;
      } else if (cheekW > 0 && span > cheekW * 0.97) {
        yLast = y;
        cheekL = l;
        cheekR = r;
      }
    }
    if (cheekW < 40) cheekW = (int)(w * 0.36);
    cheekY = (yFirst + yLast) / 2;
    int cx = (cheekL + cheekR) / 2;

    int chin = Math.Min(h - 2, (int)Math.Round(ChinAt1024[id] * h / 1024.0));

    int[] width = new int[h];
    int[] left = new int[h];
    int[] right = new int[h];
    for (int y = 0; y < h; y++) {
      int l = -1, r = -1;
      int x0 = Math.Max(0, cx - (int)(cheekW * 1.6));
      int x1 = Math.Min(w - 1, cx + (int)(cheekW * 1.6));
      for (int x = x0; x <= x1; x++) {
        int i = y * st + x * 4;
        if (IsBg(bytes[i + 2], bytes[i + 1], bytes[i])) continue;
        if (l < 0) l = x;
        r = x;
      }
      left[y] = l;
      right[y] = r;
      width[y] = l < 0 ? 0 : r - l;
    }

    int top = cheekY;
    int empty = 0;
    for (int y = cheekY; y > 1; y--) {
      if (width[y] > cheekW * 0.18) { top = y; empty = 0; }
      else {
        empty++;
        if (empty > 4) break;
      }
    }
    top = Math.Max(0, top - 6);

    int sideL = cx, sideR = cx;
    for (int y = top; y <= chin; y++) {
      if (left[y] >= 0 && left[y] < sideL) sideL = left[y];
      if (right[y] > sideR) sideR = right[y];
    }
    sideL = Math.Max(0, cx - (int)(cheekW * 1.6));
    sideR = Math.Min(w - 1, cx + (int)(cheekW * 1.6));

    return new Shot {
      Bytes = bytes, W = w, H = h, Stride = st,
      Top = 0, Bottom = chin, Left = sideL, Right = sideR, Cx = cx, CheekW = cheekW
    };
  }

  // Blonde hair overlaps skin tones; it is told apart by being yellower (green well above blue).
  static bool Skinish(int r, int g, int b, bool golden) {
    if (!IsSkin(r, g, b) && !IsShadowSkin(r, g, b)) return false;
    return !golden || g - b < 32;
  }

  static void Render(Shot shot, int top, int bottom, int left, int right, bool longHair, int hairEnd, bool golden, string dest) {
    int w = shot.W, h = shot.H, st = shot.Stride;
    var bytes = shot.Bytes;
    int cx = shot.Cx;
    int cw = shot.CheekW;

    var bg = new byte[w * h];
    var stack = new System.Collections.Generic.Stack<int>();
    for (int x = 0; x < w; x++) { stack.Push(x); stack.Push((h - 1) * w + x); }
    for (int y = 0; y < h; y++) { stack.Push(y * w); stack.Push(y * w + w - 1); }
    while (stack.Count > 0) {
      int k = stack.Pop();
      if (bg[k] != 0) continue;
      int x = k % w, y = k / w;
      int i = y * st + x * 4;
      if (!IsLooseBg(bytes[i + 2], bytes[i + 1], bytes[i])) continue;
      bg[k] = 1;
      if (x > 0) stack.Push(k - 1);
      if (x < w - 1) stack.Push(k + 1);
      if (y > 0) stack.Push(k - w);
      if (y < h - 1) stack.Push(k + w);
    }

    int hairL = cx, hairR = cx;
    int chinRow = Math.Min(h - 1, bottom);
    int run = 0;
    for (int x = cx; x >= 0; x--) {
      if (bg[chinRow * w + x] == 0) { hairL = x; run = 0; } else if (++run > 6) break;
    }
    run = 0;
    for (int x = cx; x < w; x++) {
      if (bg[chinRow * w + x] == 0) { hairR = x; run = 0; } else if (++run > 6) break;
    }
    hairL = Math.Max(hairL, cx - (int)(cw * 0.9));
    hairR = Math.Min(hairR, cx + (int)(cw * 0.9));

    var keep = new byte[w * h];
    int hairDepth = hairEnd > 0 ? Math.Min(h - 1, hairEnd * h / 1024) - bottom : (int)(cw * 0.3);
    for (int y = 0; y < h; y++) {
      for (int x = 0; x < w; x++) {
        int k = y * w + x;
        if (bg[k] != 0) continue;
        if (x < left || x > right || y < top) continue;
        int jawTop = bottom - (int)(cw * 0.42);
        if (y <= jawTop) { keep[k] = 1; continue; }
        if (y <= bottom) {
          int ji = y * st + x * 4;
          double t = (y - jawTop) / (double)(bottom - jawTop);
          double half = Math.Max(cw * 0.14, cw * 0.5 * Math.Sqrt(Math.Max(0, 1 - t * t)));
          bool skinish = Skinish(bytes[ji + 2], bytes[ji + 1], bytes[ji], golden);
          if (golden && Math.Abs(x - cx) > cw * 0.36) skinish = false;
          if ((skinish || !longHair) && Math.Abs(x - cx) > half) continue;
          keep[k] = 1;
          continue;
        }
        if (!longHair || y > bottom + hairDepth) continue;
        int i = y * st + x * 4;
        int r = bytes[i + 2], g = bytes[i + 1], b = bytes[i];
        if (!golden && Skinish(r, g, b, golden)) continue;
        if (golden && IsSkin(r, g, b) && g - b < 22) continue;
        if (golden && Math.Max(r, Math.Max(g, b)) - Math.Min(r, Math.Min(g, b)) < 25) continue;
        double gap = golden ? cw * 0.34 + Math.Max(0, y - bottom - hairDepth * 0.55) * 0.8 : cw * 0.36 + (y - bottom) * 0.7;
        if (Math.Abs(x - cx) < gap) continue;
        int shrink = golden ? 0 : (int)((y - bottom) * 0.35);
        if (x < hairL + shrink || x > hairR - shrink) continue;
        keep[k] = 1;
      }
    }

    // Only the blob connected to the middle of the face survives.
    var head = new byte[w * h];
    int seed = ((top + bottom) / 2) * w + cx;
    stack.Push(seed);
    while (stack.Count > 0) {
      int k = stack.Pop();
      if (head[k] != 0 || keep[k] == 0) continue;
      head[k] = 1;
      int x = k % w, y = k / w;
      if (x > 0) stack.Push(k - 1);
      if (x < w - 1) stack.Push(k + 1);
      if (y > 0) stack.Push(k - w);
      if (y < h - 1) stack.Push(k + w);
    }
    keep = head;

    for (int pass = 0; pass < 2; pass++) {
      var trimmed = (byte[])keep.Clone();
      for (int y = 1; y < h - 1; y++) {
        for (int x = 1; x < w - 1; x++) {
          int k = y * w + x;
          if (keep[k] == 0) continue;
          bool edge = keep[k - 1] == 0 || keep[k + 1] == 0 || keep[k - w] == 0 || keep[k + w] == 0;
          if (!edge) continue;
          int i = y * st + x * 4;
          int r = bytes[i + 2], g = bytes[i + 1], b = bytes[i];
          int mn = Math.Min(r, Math.Min(g, b));
          int mx = Math.Max(r, Math.Max(g, b));
          if (mn >= 175 && mx - mn < 45) trimmed[k] = 0;
        }
      }
      keep = trimmed;
    }

    int minX = w, minY = h, maxX = 0, maxY = 0;
    for (int y = 0; y < h; y++) {
      for (int x = 0; x < w; x++) {
        if (keep[y * w + x] == 0) continue;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }

    int cropW = Math.Max(1, maxX - minX + 1);
    int cropH = Math.Max(1, maxY - minY + 1);
    int targetW = 64;
    int targetH = Math.Max(1, (int)Math.Round(targetW * (cropH / (double)cropW)));
    using (var small = new Bitmap(targetW, targetH, PixelFormat.Format32bppArgb)) {
      var sd = small.LockBits(new Rectangle(0, 0, targetW, targetH), ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
      var sb = new byte[sd.Stride * targetH];
      int step = 24;
      for (int y = 0; y < targetH; y++) {
        int sy0 = minY + (int)(y * cropH / (double)targetH);
        int sy1 = Math.Min(h, Math.Max(sy0 + 1, minY + (int)((y + 1) * cropH / (double)targetH)));
        for (int x = 0; x < targetW; x++) {
          int sx0 = minX + (int)(x * cropW / (double)targetW);
          int sx1 = Math.Min(w, Math.Max(sx0 + 1, minX + (int)((x + 1) * cropW / (double)targetW)));
          int oi = y * sd.Stride + x * 4;
          int count = 0, total = 0, sr = 0, sg = 0, sbl = 0;
          for (int yy = sy0; yy < sy1; yy++) {
            for (int xx = sx0; xx < sx1; xx++) {
              total++;
              if (keep[yy * w + xx] == 0) continue;
              int si = yy * st + xx * 4;
              sr += bytes[si + 2]; sg += bytes[si + 1]; sbl += bytes[si];
              count++;
            }
          }
          if (count * 2 < total) { sb[oi + 3] = 0; continue; }
          int r = sr / count, gch = sg / count, b = sbl / count;
          sb[oi] = (byte)Math.Min(255, (int)(Math.Round(b / (double)step) * step));
          sb[oi + 1] = (byte)Math.Min(255, (int)(Math.Round(gch / (double)step) * step));
          sb[oi + 2] = (byte)Math.Min(255, (int)(Math.Round(r / (double)step) * step));
          sb[oi + 3] = 255;
        }
      }
      for (int pass = 0; pass < 3; pass++) {
        var cleaned = (byte[])sb.Clone();
        for (int y = 0; y < targetH; y++) {
          for (int x = 0; x < targetW; x++) {
            int i = y * sd.Stride + x * 4;
            if (sb[i + 3] == 0) continue;
            bool edge = x == 0 || y == 0 || x == targetW - 1 || y == targetH - 1
              || sb[i - 4 + 3] == 0 || sb[i + 4 + 3] == 0 || sb[i - sd.Stride + 3] == 0 || sb[i + sd.Stride + 3] == 0;
            if (!edge) continue;
            int mn = Math.Min(sb[i], Math.Min(sb[i + 1], sb[i + 2]));
            int mx = Math.Max(sb[i], Math.Max(sb[i + 1], sb[i + 2]));
            if (mn >= 165 && mx - mn < 40) cleaned[i + 3] = 0;
          }
        }
        sb = cleaned;
      }
      var outlined = (byte[])sb.Clone();
      for (int y = 1; y < targetH - 1; y++) {
        for (int x = 1; x < targetW - 1; x++) {
          int i = y * sd.Stride + x * 4;
          if (sb[i + 3] > 0) continue;
          bool touch = sb[i - 4 + 3] > 0 || sb[i + 4 + 3] > 0 || sb[i - sd.Stride + 3] > 0 || sb[i + sd.Stride + 3] > 0;
          if (!touch) continue;
          outlined[i] = 28;
          outlined[i + 1] = 20;
          outlined[i + 2] = 22;
          outlined[i + 3] = 255;
        }
      }
      Marshal.Copy(outlined, 0, sd.Scan0, outlined.Length);
      small.UnlockBits(sd);
      small.Save(dest, ImageFormat.Png);
      double chinAt = (bottom - minY) / (double)cropH;
      double midAt = (shot.Cx - minX) / (double)cropW;
      Console.WriteLine("CHIN " + Path.GetFileName(dest) + " " + chinAt.ToString("0.000") + " " + midAt.ToString("0.000"));
    }
  }

  public static void Main(string[] args) {
    string assetDir = args[0];
    string outDir = args[1];
    Directory.CreateDirectory(outDir);
    int[,] ids = {
      {94178, 94168}, {94179, 94169}, {94180, 94170}, {94181, 94171},
      {94182, 94172}, {94183, 94173}, {94186, 94176}, {94184, 94174},
      {94185, 94175}, {94187, 94177}, {94188, 94189}, {94190, 94191}
    };
    string[] moods = { "happy", "angry" };
    using (var sheet = new Bitmap(20 + 4 * 200, 16 + 12 * 230))
    using (var g = Graphics.FromImage(sheet))
    using (var font = new Font("Courier New", 12)) {
      g.Clear(Color.FromArgb(255, 44, 36, 40));
      g.InterpolationMode = InterpolationMode.NearestNeighbor;
      g.PixelOffsetMode = PixelOffsetMode.Half;
      for (int n = 0; n < 12; n++) {
        string[] src = new string[2];
        var shots = new Shot[2];
        for (int m = 0; m < 2; m++) {
          foreach (var file in Directory.GetFiles(assetDir, "*_" + ids[n, m] + "-*.jpg")) src[m] = file;
          if (src[m] == null) throw new Exception("missing " + ids[n, m]);
          shots[m] = Analyze(src[m], ids[n, m]);
          Console.WriteLine((n + 1) + " " + moods[m]
            + " top " + shots[m].Top + " bot " + shots[m].Bottom
            + " h " + shots[m].H);
        }
        int top = Math.Min(shots[0].Top, shots[1].Top);
        int bottom = Math.Max(shots[0].Bottom, shots[1].Bottom);
        int left = Math.Min(shots[0].Left, shots[1].Left);
        int right = Math.Max(shots[0].Right, shots[1].Right);
        for (int m = 0; m < 2; m++) {
          string dest = Path.Combine(outDir, (n + 1).ToString("00") + "-" + moods[m] + ".png");
          Render(shots[m], top, bottom, left, right, LongHair[n], HairEnd1024[n], n == 0, dest);
          Console.WriteLine(dest);
          using (var face = Image.FromFile(dest)) {
            int x = 10 + m * 200;
            int y = 8 + n * 230;
            g.DrawString((n + 1).ToString("00") + " " + moods[m] + " " + face.Width + "x" + face.Height, font, Brushes.White, x, y);
            int dw = 160;
            int dh = (int)(dw * (face.Height / (double)face.Width));
            g.DrawImage(face, x, y + 20, dw, dh);
          }
          using (var photo = Image.FromFile(src[m])) {
            int px = 10 + (2 + m) * 200;
            int py = 28 + n * 230;
            g.DrawImage(photo, px, py, 190, 190);
            int ly = py + (int)(shots[m].Bottom * 190.0 / shots[m].H);
            g.DrawLine(Pens.Red, px, ly, px + 190, ly);
          }
        }
      }
      string sheetPath = Path.Combine(outDir, "_sheet.png");
      sheet.Save(sheetPath, ImageFormat.Png);
      Console.WriteLine(sheetPath);
    }
  }
}
