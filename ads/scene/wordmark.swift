import AppKit
// Outlines of the app's wordmark in its own font (system UI, weight 800), as Bezier contours for Blender.
let f = NSFont.systemFont(ofSize: 100, weight: .heavy)
let line = CTLineCreateWithAttributedString(NSAttributedString(string: "Sol y Cerveza", attributes: [.font: f, .kern: -1.5]))
var out: [[[[Double]]]] = []
for r in CTLineGetGlyphRuns(line) as! [CTRun] { let n = CTRunGetGlyphCount(r); var g = [CGGlyph](repeating: 0, count: n), p = [CGPoint](repeating: .zero, count: n); CTRunGetGlyphs(r, CFRange(), &g); CTRunGetPositions(r, CFRange(), &p)
  let rf = (CTRunGetAttributes(r) as NSDictionary)[kCTFontAttributeName] as! CTFont
  for i in 0..<n { guard let path = CTFontCreatePathForGlyph(rf, g[i], nil)?.normalized(using: .winding) else { continue }; var cs: [[[Double]]] = [], c: [[Double]] = [], cur = CGPoint.zero; let o = p[i]
    func P(_ q: CGPoint) -> [Double] { [Double(q.x + o.x) / 100, Double(q.y + o.y) / 100] }
    path.applyWithBlock { e in let q = e.pointee.points; switch e.pointee.type {
      case .moveToPoint: c = [P(q[0])]; cur = q[0]
      case .addLineToPoint: c.append(P(q[0])); cur = q[0]
      case .addQuadCurveToPoint: for k in 1...8 { let t = CGFloat(k) / 8, u = 1 - t; c.append(P(CGPoint(x: u*u*cur.x + 2*u*t*q[0].x + t*t*q[1].x, y: u*u*cur.y + 2*u*t*q[0].y + t*t*q[1].y))) }; cur = q[1]
      case .addCurveToPoint: for k in 1...10 { let t = CGFloat(k) / 10, u = 1 - t; c.append(P(CGPoint(x: u*u*u*cur.x + 3*u*u*t*q[0].x + 3*u*t*t*q[1].x + t*t*t*q[2].x, y: u*u*u*cur.y + 3*u*u*t*q[0].y + 3*u*t*t*q[1].y + t*t*t*q[2].y))) }; cur = q[2]
      case .closeSubpath: if c.count > 2 { cs.append(c) }; c = []
      @unknown default: break } }
    if !cs.isEmpty { out.append(cs) } } }
print(String(data: try! JSONSerialization.data(withJSONObject: out), encoding: .utf8)!)
