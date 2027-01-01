import Speech
import AVFoundation
@main struct M { static func main() async throws {
  for p in CommandLine.arguments.dropFirst() {
    let t = SpeechTranscriber(locale: Locale(identifier: "es_ES"), transcriptionOptions: [], reportingOptions: [], attributeOptions: [.audioTimeRange, .transcriptionConfidence])
    let an = SpeechAnalyzer(modules: [t])
    let f = try AVAudioFile(forReading: URL(fileURLWithPath: p))
    let r = Task { var o = ""; for try await x in t.results { for run in x.text.runs { let s = String(x.text[run.range].characters); if let q = run.audioTimeRange { o += String(format: "%@[%.2f-%.2f c%.2f] ", s, q.start.seconds, q.end.seconds, run.transcriptionConfidence ?? 0) } else { o += s } } }; return o }
    if let e = try await an.analyzeSequence(from: f) { try await an.finalizeAndFinish(through: e) } else { await an.cancelAndFinishNow() }
    print("== \(p)\n\(try await r.value)")
  } } }
