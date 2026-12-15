// Делает заставки запуска для iPhone (картинка, которую iOS показывает, пока открывается приложение).
// Запуск из папки проекта (после make-icons.swift):  swift tools/make-splash.swift
// Размеры — в пикселях экрана, портрет. Список тегов для index.html печатается в конце.
import AppKit

// (ширина в точках, высота в точках, масштаб)
let devices: [(Int, Int, Int)] = [
    (375, 667, 2), (414, 896, 2), (375, 812, 3), (414, 896, 3), (390, 844, 3), (428, 926, 3),
    (393, 852, 3), (430, 932, 3), (402, 874, 3), (440, 956, 3), (420, 912, 3),
]
guard let icon = NSImage(contentsOf: URL(fileURLWithPath: "icons/icon-512.png")) else { fatalError("нет icons/icon-512.png") }
let bg = NSColor(srgbRed: 1, green: 0.965, blue: 0.91, alpha: 1)          // #FFF6E8
let text = NSColor(srgbRed: 0.18, green: 0.14, blue: 0.14, alpha: 1)      // #2E2424
let muted = NSColor(srgbRed: 0.54, green: 0.48, blue: 0.45, alpha: 1)     // #8A7B74
var tags: [String] = []

func font(_ size: CGFloat, _ weight: NSFont.Weight) -> NSFont {
    let f = NSFont.systemFont(ofSize: size, weight: weight)
    if let d = f.fontDescriptor.withDesign(.rounded) { return NSFont(descriptor: d, size: size) ?? f }
    return f
}

for (w, h, s) in devices {
    let W = w * s, H = h * s
    let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: W, pixelsHigh: H, bitsPerSample: 8, samplesPerPixel: 4,
                               hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
    bg.setFill(); NSRect(x: 0, y: 0, width: W, height: H).fill()

    let side = CGFloat(W) * 0.34
    let iconRect = NSRect(x: (CGFloat(W) - side) / 2, y: CGFloat(H) * 0.52, width: side, height: side)
    NSGraphicsContext.saveGraphicsState()
    NSBezierPath(roundedRect: iconRect, xRadius: side * 0.225, yRadius: side * 0.225).addClip()
    icon.draw(in: iconRect)
    NSGraphicsContext.restoreGraphicsState()

    func center(_ str: String, _ f: NSFont, _ c: NSColor, _ y: CGFloat) {
        let a = NSAttributedString(string: str, attributes: [.font: f, .foregroundColor: c])
        let size = a.size()
        a.draw(at: NSPoint(x: (CGFloat(W) - size.width) / 2, y: y))
    }
    let unit = CGFloat(s)
    center("Aeterna", font(34 * unit, .heavy), text, iconRect.minY - 64 * unit)
    center("итальянский · немецкий", font(17 * unit, .semibold), muted, iconRect.minY - 96 * unit)
    NSGraphicsContext.restoreGraphicsState()

    let name = "icons/splash/splash-\(W)x\(H).png"
    try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: name))
    tags.append("  <link rel=\"apple-touch-startup-image\" href=\"\(name)\" media=\"(device-width: \(w)px) and (device-height: \(h)px) and (-webkit-device-pixel-ratio: \(s)) and (orientation: portrait)\">")
}
print(tags.joined(separator: "\n"))
