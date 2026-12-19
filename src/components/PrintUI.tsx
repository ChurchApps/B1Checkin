import React from "react";
import { Dimensions, Platform, Text, View } from "react-native";
import { WebView } from "react-native-webview";
import ViewShot, { captureRef, releaseCapture } from "react-native-view-shot";
import * as PrinterHelper from "printer-helper";
import { sendLabels } from "../helpers/printJob";
import { useAppTheme } from "../theme";
import { Button, Sheet } from "./ui";

interface Props {
  htmlLabels: string[];
  onPrintComplete: () => void;
  onSkip: () => void;
  onLog?: (message: string) => void;
}

const width = Dimensions.get("window").width * 0.9;
const height = width / 3.5 * 1.1;
const ready = `
  Promise.all([document.fonts.ready, ...Array.from(document.images, img => img.decode())])
    .then(() => requestAnimationFrame(() => requestAnimationFrame(() => window.ReactNativeWebView.postMessage("ready"))))
    .catch(() => window.ReactNativeWebView.postMessage("failed"));
  true;`;

export function PrintRecovery({ retry, skip }: { retry: () => void; skip: () => void }) {
  const theme = useAppTheme();
  return <Sheet visible dismissible={false}>
    <View style={{ gap: theme.spacing.md }}>
      <Text style={{ ...theme.type.h2 }}>Labels need attention</Text>
      <Text style={theme.type.bodyLg}>{Platform.OS === "web" ? "Printing requires a native station. Ask a volunteer for help." : "Check the printer before retrying. Some labels may have printed. Retrying sends the entire set again."}</Text>
      {Platform.OS !== "web" && <Button label="Retry printing" onPress={retry} />}
      <Button label="Continue without printing" variant="outline" onPress={skip} />
    </View>
  </Sheet>;
}

function Batch({ htmlLabels, onLog, onPrintComplete, fail }: Omit<Props, "onSkip"> & { fail: () => void }) {
  const [index, setIndex] = React.useState(0);
  const shot = React.useRef(null);
  const uris = React.useRef<string[]>([]);
  const active = React.useRef(true);
  const stop = React.useRef<() => void>(() => {});
  const capturing = React.useRef(-1);
  const error = (message: string) => {
    if (!active.current) return;
    active.current = false;
    onLog?.("Print failed: " + message);
    fail();
  };
  React.useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      stop.current();
      uris.current.splice(0).forEach(uri => releaseCapture(uri));
    };
  }, []);
  const sent = index === htmlLabels.length;
  React.useEffect(() => {
    if (sent) return;
    const timer = setTimeout(() => error("Label rendering timed out"), 15000);
    return () => clearTimeout(timer);
  }, [index, sent]);

  const capture = async (message: string) => {
    if (!active.current || capturing.current >= index) return;
    if (message !== "ready") return error("Label resources unavailable");
    capturing.current = index;
    try {
      const uri = await captureRef(shot, { format: "jpg", quality: 1 });
      if (!active.current) return releaseCapture(uri);
      uris.current.push(uri);
      setIndex(index + 1);
      if (index + 1 === htmlLabels.length) {
        onLog?.("Sending " + uris.current.length + " labels");
        stop.current = sendLabels(PrinterHelper, uris.current, onPrintComplete, error);
      }
    } catch (e) { error(String(e)); }
  };
  if (sent) return null;
  return <View pointerEvents="none" style={{ position: "absolute", opacity: 0.01 }}>
    <ViewShot ref={shot} style={{ width, height }}>
      <WebView key={index} source={{ html: htmlLabels[index] }} injectedJavaScript={ready}
        onMessage={event => capture(event.nativeEvent.data)} onError={() => error("WebView load failed")} />
    </ViewShot>
  </View>;
}

export default function PrintUI({ onSkip, ...props }: Props) {
  const [failed, setFailed] = React.useState(Platform.OS === "web");
  return failed ? <PrintRecovery retry={() => setFailed(false)} skip={onSkip} />
    : <Batch {...props} fail={() => setFailed(true)} />;
}
