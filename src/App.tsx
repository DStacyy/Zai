import React, { useMemo, useState } from "react";
import { Sidebar } from "./components/layout/Sidebar";
import { ToastContainer } from "./components/layout/ToastContainer";
import { PlayerStage } from "./components/player/PlayerStage";
import { AppProvider, useApp } from "./context/AppContext";
import { useKeyboardShortcuts } from "./hooks/useKeyboardShortcuts";
import { useThemeSync } from "./hooks/useThemeSync";
import { AboutPage } from "./pages/AboutPage";
import { LibraryPage } from "./pages/LibraryPage";
import { PlaylistPage } from "./pages/PlaylistPage";
import { SettingsPage } from "./pages/SettingsPage";
import { toggleAppFullscreen } from "./services/tauriBridge";

const AppShell: React.FC = () => {
  const {
    activePage,
    setActivePage,
    settings,
    updateSettings,
    hardwareProfile,
    isFullscreen,
    setIsFullscreen,
    isMiniPlayer,
    setIsMiniPlayer,
    currentMedia,
    togglePlayPause,
    seekRelative,
    changeVolume,
    volume,
    toggleMute,
    playNext,
    playPrevious,
    promptOpenFile,
    promptOpenFolderAndBrowse,
    setPointA,
    setPointB,
    clearLoop,
    stepFrame,
  } = useApp();

  useThemeSync(settings.appearance, hardwareProfile);

  const [addMarkerTrigger, setAddMarkerTrigger] = useState(0);
  const [screenshotTrigger, setScreenshotTrigger] = useState(0);
  const [addNoteTrigger, setAddNoteTrigger] = useState(0);

  const shortcutHandlers = useMemo(
    () => ({
      playPause: () => togglePlayPause(),
      seekBackward: () => seekRelative(-settings.playback.seekStepSec),
      seekForward: () => seekRelative(settings.playback.seekStepSec),
      volumeUp: () => changeVolume(volume + 0.05),
      volumeDown: () => changeVolume(volume - 0.05),
      mute: () => toggleMute(),
      fullscreen: () => {
        toggleAppFullscreen()
          .then((fs) => setIsFullscreen(fs))
          .catch(() => {});
      },
      nextVideo: () => playNext(),
      prevVideo: () => playPrevious(),
      openFile: () => {
        promptOpenFile();
      },
      openFolder: () => {
        promptOpenFolderAndBrowse();
      },
      setLoopA: () => setPointA(),
      setLoopB: () => setPointB(),
      clearLoop: () => clearLoop(),
      addMarker: () => {
        if (currentMedia) {
          setActivePage("now-playing");
          setIsMiniPlayer(false);
          setAddMarkerTrigger((n) => n + 1);
        }
      },
      prevFrame: () => stepFrame(-1),
      nextFrame: () => stepFrame(1),
      takeScreenshot: () => setScreenshotTrigger((n) => n + 1),
      addNote: () => setAddNoteTrigger((n) => n + 1),
      toggleSubtitles: () =>
        updateSettings((prev) => ({
          ...prev,
          subtitles: { ...prev.subtitles, enabled: !prev.subtitles.enabled },
        })),
      toggleMiniPlayer: () => {
        if (!currentMedia) return;
        if (!isMiniPlayer) {
          setIsMiniPlayer(true);
          if (activePage === "now-playing") {
            setActivePage("library");
          }
        } else {
          setIsMiniPlayer(false);
          setActivePage("now-playing");
        }
      },
    }),
    [
      activePage,
      changeVolume,
      clearLoop,
      currentMedia,
      isMiniPlayer,
      playNext,
      playPrevious,
      promptOpenFile,
      promptOpenFolderAndBrowse,
      seekRelative,
      setActivePage,
      setIsFullscreen,
      setIsMiniPlayer,
      setPointA,
      setPointB,
      settings.playback.seekStepSec,
      stepFrame,
      toggleMute,
      togglePlayPause,
      updateSettings,
      volume,
    ]
  );

  useKeyboardShortcuts(settings.shortcuts, shortcutHandlers, true);

  return (
    <div className={`app-shell ${isFullscreen ? "is-fullscreen" : ""}`}>
      {!isFullscreen && <Sidebar />}

      <main className="main-workspace">
        {/* Render non-player pages when active (or when Now Playing switched into Mini Player) */}
        {(activePage === "library" ||
          (activePage === "now-playing" && isMiniPlayer)) && <LibraryPage />}
        {activePage === "playlist" && <PlaylistPage />}
        {activePage === "settings" && <SettingsPage />}
        {activePage === "about" && <AboutPage />}

        {/* Persistent Video Engine + Full Now Playing Stage / Floating Mini-Player */}
        <PlayerStage
          externalAddMarkerTrigger={addMarkerTrigger}
          externalScreenshotTrigger={screenshotTrigger}
          externalAddNoteTrigger={addNoteTrigger}
        />
      </main>

      <ToastContainer />
    </div>
  );
};

export const App: React.FC = () => (
  <AppProvider>
    <AppShell />
  </AppProvider>
);

export default App;
