// Делает PNG-иконки из icons/icon.svg (iPhone требует PNG).
// Запуск из папки проекта:  swift tools/make-icons.swift
import AppKit

let src = URL(fileURLWithPath: "icons/icon.svg")
guard let svg = NSImage(contentsOf: src) else { fatalError("Не удалось открыть icons/icon.svg") }

for size in [180, 192, 512] {
    let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: size, pixelsHigh: size,
                               bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
                               colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
    svg.draw(in: NSRect(x: 0, y: 0, width: size, height: size))
    NSGraphicsContext.restoreGraphicsState()
    let png = rep.representation(using: .png, properties: [:])!
    try! png.write(to: URL(fileURLWithPath: "icons/icon-\(size).png"))
    print("icons/icon-\(size).png")
}
