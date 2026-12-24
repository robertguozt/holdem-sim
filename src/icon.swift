import Cocoa
// Renders the app icon: a poker chip and a card on an ink tile.
let size = 1024.0
let img = NSImage(size: NSSize(width: size, height: size))
img.lockFocus()
let ink = NSColor(red: 0x0e/255, green: 0x15/255, blue: 0x12/255, alpha: 1)
let ink3 = NSColor(red: 0x1f/255, green: 0x2c/255, blue: 0x26/255, alpha: 1)
let bone = NSColor(red: 0xec/255, green: 0xe6/255, blue: 0xd6/255, alpha: 1)
let signal = NSColor(red: 0xe4/255, green: 0x57/255, blue: 0x2e/255, alpha: 1)
ink.setFill()
NSBezierPath(roundedRect: NSRect(x: 100, y: 100, width: 824, height: 824), xRadius: 184, yRadius: 184).fill()
let ctx = NSGraphicsContext.current!.cgContext
// card
ctx.saveGState()
ctx.translateBy(x: 590, y: 560); ctx.rotate(by: -10 * .pi / 180)
bone.setFill()
NSBezierPath(roundedRect: NSRect(x: -150, y: -210, width: 300, height: 420), xRadius: 28, yRadius: 28).fill()
let r = NSAttributedString(string: "A", attributes: [.font: NSFont(name: "Georgia-Bold", size: 190) ?? NSFont.boldSystemFont(ofSize: 190), .foregroundColor: ink])
let s = NSAttributedString(string: "♠", attributes: [.font: NSFont.systemFont(ofSize: 130), .foregroundColor: ink])
r.draw(at: NSPoint(x: -r.size().width/2, y: -10))
s.draw(at: NSPoint(x: -s.size().width/2, y: -175))
ctx.restoreGState()
// chip
let c = NSPoint(x: 380, y: 380), R = 210.0
ink.setFill(); NSBezierPath(ovalIn: NSRect(x: c.x-R-18, y: c.y-R-18, width: 2*(R+18), height: 2*(R+18))).fill()
signal.setFill(); NSBezierPath(ovalIn: NSRect(x: c.x-R, y: c.y-R, width: 2*R, height: 2*R)).fill()
bone.setFill()
for k in 0..<8 {
    ctx.saveGState()
    ctx.translateBy(x: c.x, y: c.y); ctx.rotate(by: Double(k) * .pi / 4)
    NSBezierPath(rect: NSRect(x: R-58, y: -22, width: 58, height: 44)).fill()
    ctx.restoreGState()
}
ink3.setFill(); NSBezierPath(ovalIn: NSRect(x: c.x-120, y: c.y-120, width: 240, height: 240)).fill()
bone.setStroke()
let ring = NSBezierPath(ovalIn: NSRect(x: c.x-100, y: c.y-100, width: 200, height: 200)); ring.lineWidth = 8; ring.stroke()
img.unlockFocus()
let rep = NSBitmapImageRep(data: img.tiffRepresentation!)!
try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: CommandLine.arguments[1]))
