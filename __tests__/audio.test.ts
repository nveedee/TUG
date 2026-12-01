import { AudioService } from '../src/services/AudioService';

const mockPlayers: {
  play: jest.Mock;
  pause: jest.Mock;
  seekTo: jest.Mock;
}[] = [];

jest.mock('expo-audio', () => ({
  createAudioPlayer: jest.fn(() => {
    const player = {
      play: jest.fn(),
      pause: jest.fn(),
      seekTo: jest.fn(() => Promise.resolve()),
      volume: 0,
    };
    mockPlayers.push(player);
    return player;
  }),
  setAudioModeAsync: jest.fn(() => Promise.resolve()),
}));

describe('AudioService prioritisation', () => {
  let dateNow: jest.SpyInstance<number, []>;

  beforeAll(() => {
    dateNow = jest.spyOn(Date, 'now').mockReturnValue(1000);
    AudioService.init();
  });

  afterAll(() => {
    jest.restoreAllMocks();
  });

  it('applies cooldowns and gives matches priority over contact audio', () => {
    AudioService.play('connect');
    expect(mockPlayers.filter((player) => player.play.mock.calls.length > 0)).toHaveLength(1);

    AudioService.play('connect');
    expect(mockPlayers.filter((player) => player.play.mock.calls.length > 0)).toHaveLength(1);

    dateNow.mockReturnValue(1100);
    AudioService.play('match');
    expect(mockPlayers.filter((player) => player.play.mock.calls.length > 0)).toHaveLength(2);
    expect(mockPlayers.some((player) => player.pause.mock.calls.length > 0)).toBe(true);

    dateNow.mockReturnValue(1150);
    AudioService.play('connect');
    expect(mockPlayers.filter((player) => player.play.mock.calls.length > 0)).toHaveLength(2);
  });
});
