/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export class AlarmService {
  private audioCtx: AudioContext | null = null;
  private oscillator: OscillatorNode | null = null;
  private oscillator2: OscillatorNode | null = null;
  private gainNode: GainNode | null = null;
  private isPlaying = false;

  private vibrationInterval: any = null;

  private initAudio() {
    if (!this.audioCtx) {
      this.audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    // Resume audio context if it's suspended (common in browsers)
    if (this.audioCtx?.state === 'suspended') {
      this.audioCtx.resume();
    }
  }

  public startAlarm() {
    if (this.isPlaying) return;
    this.initAudio();
    if (!this.audioCtx) return;

    this.oscillator = this.audioCtx.createOscillator();
    this.oscillator2 = this.audioCtx.createOscillator();
    this.gainNode = this.audioCtx.createGain();

    // Alarm effect
    this.oscillator.type = 'triangle';
    this.oscillator.frequency.setValueAtTime(440, this.audioCtx.currentTime);
    this.oscillator.frequency.exponentialRampToValueAtTime(880, this.audioCtx.currentTime + 0.5);
    
    this.oscillator2.type = 'sawtooth';
    this.oscillator2.frequency.setValueAtTime(220, this.audioCtx.currentTime);

    // Beeping effect using LFO
    const lfo = this.audioCtx.createOscillator();
    lfo.type = 'square';
    lfo.frequency.setValueAtTime(2, this.audioCtx.currentTime); // Normal pace beep
    
    const lfoGain = this.audioCtx.createGain();
    lfoGain.gain.setValueAtTime(0.7, this.audioCtx.currentTime);

    lfo.connect(lfoGain);
    lfoGain.connect(this.gainNode.gain);

    this.oscillator.connect(this.gainNode);
    this.oscillator2.connect(this.gainNode);
    this.gainNode.connect(this.audioCtx.destination);

    // Vibration Loop while active
    if ("vibrate" in navigator) {
      this.vibrationInterval = setInterval(() => {
        navigator.vibrate([400, 200, 400]);
      }, 1000);
    }

    // Continuous loop of frequency sweep
    const sweep = () => {
      if (!this.isPlaying || !this.oscillator || !this.audioCtx) return;
      
      const osc = this.oscillator;
      const ctx = this.audioCtx;
      
      osc.frequency.setValueAtTime(440, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.5);
      setTimeout(sweep, 500);
    };

    this.oscillator.start();
    this.oscillator2.start();
    lfo.start();
    this.isPlaying = true;
    sweep();
  }

  public stopAlarm() {
    if (this.oscillator) {
      try { this.oscillator.stop(); } catch(e) {}
      this.oscillator.disconnect();
      this.oscillator = null;
    }
    if (this.oscillator2) {
      try { this.oscillator2.stop(); } catch(e) {}
      this.oscillator2.disconnect();
      this.oscillator2 = null;
    }
    if (this.gainNode) {
      this.gainNode.disconnect();
      this.gainNode = null;
    }

    if (this.vibrationInterval) {
      clearInterval(this.vibrationInterval);
      this.vibrationInterval = null;
      if ("vibrate" in navigator) navigator.vibrate(0);
    }

    this.isPlaying = false;
  }

  public getIsPlaying() {
    return this.isPlaying;
  }

  public async askPermission() {
    if (!("Notification" in window)) return false;
    if (Notification.permission === "granted") return true;
    
    if (Notification.permission !== "denied") {
      const permission = await Notification.requestPermission();
      return permission === "granted";
    }
    return false;
  }

  public async sendNotification(title: string, body: string) {
    if (!("Notification" in window)) {
      console.warn("Notifications not supported in this browser.");
      return;
    }

    if (Notification.permission === "granted") {
      try {
        if ('serviceWorker' in navigator) {
          const registration = await navigator.serviceWorker.ready;
          if (registration) {
            console.log("Sending SW notification:", title);
            await registration.showNotification(title, {
              body,
              icon: '/favicon.ico',
              badge: '/favicon.ico',
              vibrate: [500, 100, 500, 100, 500],
              tag: 'paras-alert',
              renotify: true,
              requireInteraction: true,
              data: { url: window.location.origin }
            } as any);
            return;
          }
        }
        
        // Fallback to standard Notification if SW not available
        console.log("Sending standard notification:", title);
        new Notification(title, { 
          body, 
          icon: '/favicon.ico',
          tag: 'paras-alert',
          requireInteraction: true
        } as any);
      } catch (e) {
        console.error("Failed to send notification:", e);
        // Extreme fallback
        try { new Notification(title, { body }); } catch(err) {}
      }
    } else {
      console.warn("Notification permission is", Notification.permission);
    }
  }
}

export const alarmService = new AlarmService();
