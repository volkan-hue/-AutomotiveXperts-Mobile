import ExpoModulesCore
import Vision
import ImageIO
import CoreGraphics
import Foundation

public class AxDocumentOcrModule: Module {
  public func definition() -> ModuleDefinition {
    Name("AxDocumentOcr")
    AsyncFunction("recognize") { (uri: String) throws -> [[[String: Any]]] in
      guard let url = URL(string: uri), url.isFileURL,
        let source = CGImageSourceCreateWithURL(url as CFURL, nil),
        let image = CGImageSourceCreateImageAtIndex(source, 0, nil)
      else {
        throw NSError(domain: "AxDocumentOcr", code: 1, userInfo: [NSLocalizedDescriptionKey: "Bild konnte nicht geöffnet werden."])
      }
      // Input is already rendered upright by ImageManipulator. Read full
      // image plus overlapping vertical and horizontal crops to resolve tiny field codes and multi-line holder text.
      let width = CGFloat(image.width)
      let height = CGFloat(image.height)
      let regions = [CGRect(x: 0, y: 0, width: width, height: height),
                     CGRect(x: 0, y: 0, width: width * 0.60, height: height).integral,
                     CGRect(x: width * 0.40, y: 0, width: width * 0.60, height: height).integral,
                     CGRect(x: 0, y: 0, width: width, height: height * 0.65).integral,
                     CGRect(x: 0, y: height * 0.35, width: width, height: height * 0.65).integral]
      var passes: [[[String: Any]]] = []
      for (index, rect) in regions.enumerated() {
        guard let cropped = image.cropping(to: rect) else { continue }
        do {
          let request = VNRecognizeTextRequest()
          request.recognitionLevel = .accurate
          request.recognitionLanguages = ["de-DE", "en-US"]
          // Avoid dictionary correction of names, VIN, engine and KBA codes.
          request.usesLanguageCorrection = false
          request.minimumTextHeight = 0.0015
          try VNImageRequestHandler(cgImage: cropped, orientation: .up, options: [:]).perform([request])
          let rows: [[String: Any]] = (request.results ?? []).compactMap { observation in
            guard let text = observation.topCandidates(1).first else { return nil }
            let bounds = observation.boundingBox
            // Coordinates relative to this pass. JS associates labels and
            // values within each pass independently.
            return ["text": text.string, "x": Double(bounds.minX),
                    "y": Double(1 - bounds.maxY),
                    "width": Double(bounds.width), "height": Double(bounds.height)]
          }
          if !rows.isEmpty { passes.append(rows) }
        } catch {
          if index == 0 { throw error }
        }
      }
      return passes
    }
  }
}
