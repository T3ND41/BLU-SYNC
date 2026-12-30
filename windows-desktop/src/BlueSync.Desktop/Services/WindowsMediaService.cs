using System.Runtime.InteropServices;
using Windows.Media;
using Windows.Media.Control;

namespace BlueSync.Desktop.Services;

public sealed record NativeMediaSnapshot(
    bool HasSession,
    string Title,
    string Artist,
    string Album,
    string SourceApp,
    bool IsPlaying,
    double PositionSec,
    double DurationSec,
    bool Shuffle,
    string Repeat);

public sealed class WindowsMediaService
{
    private const byte VkVolumeMute = 0xAD;
    private const byte VkVolumeDown = 0xAE;
    private const byte VkVolumeUp = 0xAF;
    private const byte VkMediaNext = 0xB0;
    private const byte VkMediaPrev = 0xB1;
    private const byte VkMediaPlayPause = 0xB3;
    private const uint KeyEventFKeyUp = 0x0002;

    [DllImport("user32.dll", SetLastError = true)]
    private static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);

    public async Task<NativeMediaSnapshot> GetCurrentSnapshotAsync()
    {
        try
        {
            var manager = await GlobalSystemMediaTransportControlsSessionManager.RequestAsync();
            var session = manager?.GetCurrentSession();
            if (session is null)
            {
                return Empty();
            }

            var props = await session.TryGetMediaPropertiesAsync();
            var info = session.GetPlaybackInfo();
            var timeline = session.GetTimelineProperties();

            var isPlaying = info?.PlaybackStatus == GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing;
            var shuffle = info?.IsShuffleActive == true;
            var repeat = info?.AutoRepeatMode switch
            {
                MediaPlaybackAutoRepeatMode.Track => "one",
                MediaPlaybackAutoRepeatMode.List => "all",
                _ => "off"
            };

            var pos = timeline is not null ? Math.Max(0, (timeline.Position - timeline.StartTime).TotalSeconds) : 0;
            var dur = timeline is not null ? Math.Max(0, (timeline.EndTime - timeline.StartTime).TotalSeconds) : 0;

            return new NativeMediaSnapshot(
                HasSession: true,
                Title: string.IsNullOrWhiteSpace(props?.Title) ? "Active Media" : props.Title,
                Artist: props?.Artist ?? string.Empty,
                Album: props?.AlbumTitle ?? string.Empty,
                SourceApp: session.SourceAppUserModelId ?? "Windows Media",
                IsPlaying: isPlaying,
                PositionSec: Math.Round(pos, 1),
                DurationSec: Math.Round(dur, 1),
                Shuffle: shuffle,
                Repeat: repeat);
        }
        catch
        {
            return Empty();
        }
    }

    public async Task<bool> ExecuteCommandAsync(string command, double? value = null)
    {
        try
        {
            switch (command.ToUpperInvariant())
            {
                case "PLAY_PAUSE":
                {
                    var session = await TryGetSessionAsync();
                    if (session is not null)
                    {
                        var handled = await session.TryTogglePlayPauseAsync();
                        if (handled) return true;
                    }
                    SendKey(VkMediaPlayPause);
                    return true;
                }
                case "NEXT":
                {
                    var session = await TryGetSessionAsync();
                    if (session is not null)
                    {
                        var handled = await session.TrySkipNextAsync();
                        if (handled) return true;
                    }
                    SendKey(VkMediaNext);
                    return true;
                }
                case "PREV":
                {
                    var session = await TryGetSessionAsync();
                    if (session is not null)
                    {
                        var handled = await session.TrySkipPreviousAsync();
                        if (handled) return true;
                    }
                    SendKey(VkMediaPrev);
                    return true;
                }
                case "SEEK_BY":
                {
                    var session = await TryGetSessionAsync();
                    if (session is null || value is null) return false;
                    var tl = session.GetTimelineProperties();
                    var target = tl.Position + TimeSpan.FromSeconds(value.Value);
                    if (target < tl.StartTime) target = tl.StartTime;
                    if (tl.EndTime > tl.StartTime && target > tl.EndTime) target = tl.EndTime;
                    return await session.TryChangePlaybackPositionAsync(target.Ticks);
                }
                case "SEEK_TO":
                {
                    var session = await TryGetSessionAsync();
                    if (session is null || value is null) return false;
                    var tl = session.GetTimelineProperties();
                    var target = tl.StartTime + TimeSpan.FromSeconds(Math.Max(0, value.Value));
                    if (tl.EndTime > tl.StartTime && target > tl.EndTime) target = tl.EndTime;
                    return await session.TryChangePlaybackPositionAsync(target.Ticks);
                }
                case "SHUFFLE":
                {
                    var session = await TryGetSessionAsync();
                    if (session is null) return false;
                    var current = session.GetPlaybackInfo()?.IsShuffleActive == true;
                    return await session.TryChangeShuffleActiveAsync(!current);
                }
                case "REPEAT":
                {
                    var session = await TryGetSessionAsync();
                    if (session is null) return false;
                    var next = session.GetPlaybackInfo()?.AutoRepeatMode switch
                    {
                        MediaPlaybackAutoRepeatMode.None => MediaPlaybackAutoRepeatMode.List,
                        MediaPlaybackAutoRepeatMode.List => MediaPlaybackAutoRepeatMode.Track,
                        _ => MediaPlaybackAutoRepeatMode.None
                    };
                    return await session.TryChangeAutoRepeatModeAsync(next);
                }
                case "VOLUME_UP":
                    SendKey(VkVolumeUp);
                    return true;
                case "VOLUME_DOWN":
                    SendKey(VkVolumeDown);
                    return true;
                case "MUTE":
                    SendKey(VkVolumeMute);
                    return true;
                default:
                    return false;
            }
        }
        catch
        {
            return false;
        }
    }

    private static async Task<GlobalSystemMediaTransportControlsSession?> TryGetSessionAsync()
    {
        var manager = await GlobalSystemMediaTransportControlsSessionManager.RequestAsync();
        return manager?.GetCurrentSession();
    }

    private static void SendKey(byte vk)
    {
        keybd_event(vk, 0, 0, UIntPtr.Zero);
        keybd_event(vk, 0, KeyEventFKeyUp, UIntPtr.Zero);
    }

    private static NativeMediaSnapshot Empty() =>
        new(false, string.Empty, string.Empty, string.Empty, string.Empty, false, 0, 0, false, "off");
}
