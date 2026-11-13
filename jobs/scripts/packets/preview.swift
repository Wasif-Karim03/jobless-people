// Synchronous final-PDF rendering for a bounded visual reviewer; no thumbnail/lazy image dependency.
import Foundation
import CoreGraphics
import ImageIO
import UniformTypeIdentifiers
if CommandLine.arguments.count != 3 { exit(2) }
guard let doc=CGPDFDocument(URL(fileURLWithPath:CommandLine.arguments[1]) as CFURL),doc.numberOfPages==1,let page=doc.page(at:1) else { exit(1) }
let box=page.getBoxRect(.mediaBox),width=Int(box.width*1.5),height=Int(box.height*1.5)
guard let context=CGContext(data:nil,width:width,height:height,bitsPerComponent:8,bytesPerRow:0,space:CGColorSpaceCreateDeviceRGB(),bitmapInfo:CGImageAlphaInfo.noneSkipLast.rawValue) else { exit(1) }
context.setFillColor(CGColor(gray:1,alpha:1));context.fill(CGRect(x:0,y:0,width:width,height:height));context.scaleBy(x:1.5,y:1.5);context.drawPDFPage(page)
guard let image=context.makeImage(),let target=CGImageDestinationCreateWithURL(URL(fileURLWithPath:CommandLine.arguments[2]) as CFURL,UTType.png.identifier as CFString,1,nil) else { exit(1) }
CGImageDestinationAddImage(target,image,nil);if !CGImageDestinationFinalize(target){exit(1)}
