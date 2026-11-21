import { mapSpeechError } from './speechRecognition.web';

describe('reconhecimento de fala do Windows', () => {
  it('os códigos do Rust viram os códigos que as telas entendem', () => {
    expect(mapSpeechError('NO_SPEECH')).toBe('no-speech');
    expect(mapSpeechError('NO_MICROPHONE')).toBe('not-allowed');
    expect(mapSpeechError('LANGUAGE_MISSING')).toBe('language-not-supported');
    expect(mapSpeechError('SERVICE_NOT_ALLOWED')).toBe('service-not-allowed');
    expect(mapSpeechError('FAILED')).toBe('unknown');
    expect(mapSpeechError(undefined)).toBe('unknown');
  });
});
