/**
 * Local-only short voice clip recorder for "Teacher Demo vs My Voice" alternating playback.
 * Audio stays strictly in browser memory (Object URL) and is never uploaded.
 */
export class VoiceClipRecorder {
  private mediaRecorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private stream: MediaStream | null = null;
  private lastUrl: string | null = null;

  async start(existingStream?: MediaStream | null): Promise<boolean> {
    this.stop();
    if (typeof MediaRecorder === 'undefined') return false;
    try {
      const stream =
        existingStream ??
        (await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false },
        }));
      this.stream = existingStream ? null : stream;
      this.chunks = [];
      this.mediaRecorder = new MediaRecorder(stream);
      this.mediaRecorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) this.chunks.push(e.data);
      };
      this.mediaRecorder.start();
      return true;
    } catch {
      return false;
    }
  }

  stopAndGetUrl(): Promise<string | null> {
    return new Promise((resolve) => {
      const rec = this.mediaRecorder;
      if (!rec || rec.state === 'inactive') {
        this.cleanupStream();
        resolve(this.lastUrl);
        return;
      }
      rec.onstop = () => {
        this.cleanupStream();
        if (this.chunks.length === 0) {
          resolve(null);
          return;
        }
        if (this.lastUrl) URL.revokeObjectURL(this.lastUrl);
        const blob = new Blob(this.chunks, { type: rec.mimeType || 'audio/webm' });
        this.lastUrl = URL.createObjectURL(blob);
        resolve(this.lastUrl);
      };
      try {
        rec.stop();
      } catch {
        this.cleanupStream();
        resolve(null);
      }
    });
  }

  stop(): void {
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      try {
        this.mediaRecorder.stop();
      } catch {
        // ignore
      }
    }
    this.mediaRecorder = null;
    this.cleanupStream();
  }

  dispose(): void {
    this.stop();
    if (this.lastUrl) {
      URL.revokeObjectURL(this.lastUrl);
      this.lastUrl = null;
    }
  }

  private cleanupStream(): void {
    if (this.stream) {
      for (const t of this.stream.getTracks()) t.stop();
      this.stream = null;
    }
  }
}
