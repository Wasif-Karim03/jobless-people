// Render a private custom-scheme pairing URL to a local QR image. Never prints the credential.
import Foundation
import CoreImage
import CoreImage.CIFilterBuiltins
import AppKit
if CommandLine.arguments.count != 3 { exit(2) }
let source=URL(fileURLWithPath:CommandLine.arguments[1]),target=URL(fileURLWithPath:CommandLine.arguments[2])
guard let data=try? Data(contentsOf:source),let text=String(data:data,encoding:.utf8),let url=URL(string:text.trimmingCharacters(in:.whitespacesAndNewlines)),url.scheme=="joblesspeople",url.host=="pair" else { exit(1) }
let filter=CIFilter.qrCodeGenerator();filter.message=Data(url.absoluteString.utf8);filter.correctionLevel="M"
guard let qr=filter.outputImage else { exit(1) }
let padded=qr.composited(over:CIImage(color:.white).cropped(to:qr.extent.insetBy(dx:-4,dy:-4))).transformed(by:CGAffineTransform(scaleX:10,y:10))
guard let image=CIContext().createCGImage(padded,from:padded.extent),let png=NSBitmapImageRep(cgImage:image).representation(using:.png,properties:[:]) else { exit(1) }
try png.write(to:target,options:.atomic)
