import { selfHosted } from "../src/helpers/SelfHost";
import React, { useEffect, useRef, useCallback } from "react";
import { Image, Text, View } from "react-native";
import { router, useRootNavigationState, Href } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Updates from "expo-updates";
import { useTranslation } from "react-i18next";
import Animated, { Easing, FadeIn, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import { ApiHelper, CachedData, EnvironmentHelper, ServerHelper, SessionHelper } from "../src/helpers";
import ServerLink from "../src/components/ServerLink";
import { useCheckinTheme } from "../src/context/CheckinThemeContext";
import { fonts, palette } from "../src/theme/tokens";

const IndeterminateBar: React.FC = () => {
  const position = useSharedValue(-0.4);

  useEffect(() => {
    position.value = withRepeat(withTiming(1, { duration: 1200, easing: Easing.inOut(Easing.ease) }), -1, false);
  }, []);

  const animatedStyle = useAnimatedStyle(() => ({ left: `${position.value * 100}%` }));

  return (
    <View style={{ width: 200, height: 4, borderRadius: 2, backgroundColor: palette.line, overflow: "hidden" }}>
      <Animated.View style={[{ position: "absolute", width: "40%", height: 4, borderRadius: 2, backgroundColor: palette.b1 }, animatedStyle]} />
    </View>
  );
};

export default function Splash() {
  const { t } = useTranslation();
  const { loadTheme } = useCheckinTheme();
  const [statusMessage, setStatusMessage] = React.useState("");
  const [offline, setOffline] = React.useState(false);
  const navigationState = useRootNavigationState();
  const hasNavigated = useRef(false);
  const pendingNavigation = useRef<string | null>(null);
  const mounted = useRef(true);

  const isNavigationReady = navigationState?.key != null;

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const safeNavigate = useCallback((path: string) => {
    if (hasNavigated.current) return;

    if (!isNavigationReady) {
      pendingNavigation.current = path;
      return;
    }

    try {
      hasNavigated.current = true;
      router.replace(path as Href);
    } catch (error) {
      console.error("Navigation error:", error);
      hasNavigated.current = false;
      setTimeout(() => {
        if (!hasNavigated.current) {
          try {
            hasNavigated.current = true;
            router.replace(path as Href);
          } catch (retryError) {
            console.error("Navigation retry failed:", retryError);
            hasNavigated.current = false;
          }
        }
      }, 500);
    }
  }, [isNavigationReady]);

  useEffect(() => {
    if (isNavigationReady && pendingNavigation.current && !hasNavigated.current) {
      const path = pendingNavigation.current;
      pendingNavigation.current = null;
      safeNavigate(path);
    }
  }, [isNavigationReady, safeNavigate]);

  useEffect(() => {
    setStatusMessage(t("splash.initializing"));
    // Without knowing which server a saved sign-in belongs to, it must not be sent anywhere.
    EnvironmentHelper.init().then(checkForUpdates, () => {
      EnvironmentHelper.connect();
      safeNavigate("/login");
    });
  }, []);

  const checkForUpdates = async () => {
    try {
      if (!__DEV__ && !selfHosted) {
        setStatusMessage(t("splash.checkingUpdates"));

        const update = await Updates.checkForUpdateAsync();

        if (update.isAvailable) {
          setStatusMessage(t("splash.downloadingUpdate"));
          await Updates.fetchUpdateAsync();
          await Updates.reloadAsync();
          return;
        }
      }
    } catch (error) {
      console.error("Error checking for updates:", error);
    }

    checkStoredCredentials();
  };

  const checkStoredCredentials = async () => {
    try {
      const [selectedChurchId, churchAppearance, savedPrinter, kioskPin, stationMode, startOnScanner] = await AsyncStorage.multiGet(["@SelectedChurchId", "@ChurchAppearance", "@Printer", "@KioskPIN", "@StationMode", "@StartOnScanner"]);

      if (stationMode[1] === "manned" || stationMode[1] === "checkout") {
        CachedData.stationMode = stationMode[1];
      }
      CachedData.camera = (await AsyncStorage.getItem("@Camera")) === "back" ? "back" : "front";
      CachedData.startOnScanner = startOnScanner[1] === "true";

      if (savedPrinter[1]) {
        try {
          const parsed = JSON.parse(savedPrinter[1]);
          if (!parsed.brand) parsed.brand = "Brother";
          CachedData.printer = parsed;
        } catch (error) {
          console.error("Error parsing saved printer:", error);
        }
      }

      if (kioskPin[1]) {
        CachedData.kioskPin = kioskPin[1];
      }

      setStatusMessage(t("splash.loggingIn"));
      let churches = await SessionHelper.restore();
      while (churches === "offline") {
        setStatusMessage(t("splash.cantConnect"));
        setOffline(true);
        await new Promise(resolve => setTimeout(resolve, 5000));
        if (!mounted.current) return;
        churches = await SessionHelper.restore();
      }
      if (!mounted.current) return;
      if (!churches) {
        safeNavigate("/login");
        return;
      }

      if (selectedChurchId[1]) {
        const previousChurch = churches.find(uc => uc.church?.id?.toString() === selectedChurchId[1]);

        if (previousChurch?.church?.id) {
          setStatusMessage(t("splash.loadingChurch"));
          CachedData.userChurch = previousChurch;
          previousChurch.apis?.forEach(api => ApiHelper.setPermissions(api.keyName || "", api.jwt, api.permissions));

          try {
            CachedData.churchAppearance = await ApiHelper.getAnonymous("/settings/public/" + previousChurch.church.id, "MembershipApi");
            await AsyncStorage.setItem("@ChurchAppearance", JSON.stringify(CachedData.churchAppearance));
          } catch {
            if (churchAppearance[1]) CachedData.churchAppearance = JSON.parse(churchAppearance[1]);
          }

          loadTheme(previousChurch.church.id);
          safeNavigate(CachedData.kioskPin ? "/services" : "/setPin");
          return;
        }
      }

      safeNavigate("/selectChurch");
    } catch (error) {
      console.error("Auto-login error:", error);
      safeNavigate("/login");
    }
  };

  return (
    <View style={{ flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "#FFFFFF", gap: 40 }}>
      <Animated.View entering={FadeIn.duration(600)} style={{ alignItems: "center" }}>
        <Image source={require("../src/images/logo1.png")} style={{ width: 160, height: 160, resizeMode: "contain" }} />
      </Animated.View>
      <View style={{ alignItems: "center", gap: 16 }}>
        <IndeterminateBar />
        <Text style={{ fontSize: 15, fontFamily: fonts.regular, color: palette.ink3, textAlign: "center", paddingHorizontal: 24 }}>{statusMessage}</Text>
        {/* A server that moved would otherwise leave the station retrying forever. */}
        {offline && !!ServerHelper.address && <ServerLink />}
      </View>
    </View>
  );
}
