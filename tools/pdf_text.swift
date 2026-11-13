// Local PDF extraction using macOS PDFKit. No network or application automation.
import Foundation
import PDFKit
if CommandLine.arguments.count != 2 { fputs("usage: pdf_text.swift file.pdf\n", stderr); exit(2) }
let url = URL(fileURLWithPath: CommandLine.arguments[1])
guard let document = PDFDocument(url: url), !document.isEncrypted else { fputs("Unreadable or encrypted PDF\n", stderr); exit(1) }
var pages: [String] = []
for index in 0..<document.pageCount { pages.append(document.page(at: index)?.string ?? "") }
let output: [String: Any] = ["pages": document.pageCount, "text": pages.joined(separator: "\n\n"), "engine": "PDFKit"]
let bytes = try JSONSerialization.data(withJSONObject: output, options: [.sortedKeys])
FileHandle.standardOutput.write(bytes)
