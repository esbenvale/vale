// Microphone feature is switched off: this stand-in keeps the game working.
export function createVoice() {
  return {
    start: async () => { throw new Error('Microphone not installed'); },
    stop() {},
    level: () => 0,
    isOn: () => false,
    mode: () => 'off',
  };
}
