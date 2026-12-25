import React from "react";
import { router, Stack } from "expo-router";
import { View } from "react-native";
import { useTranslation } from "react-i18next";
import { Button, EmptyState } from "../src/components/ui";
import { useAppTheme } from "../src/theme";

function NotFoundScreen() {
  const { t } = useTranslation();
  const theme = useAppTheme();
  return (
    <>
      <Stack.Screen options={{ title: "Oops!" }} />
      <View style={{ flex: 1, backgroundColor: theme.colors.canvas, alignItems: "center", justifyContent: "center", padding: theme.spacing.xl }}>
        <EmptyState
          icon="explore-off"
          title={t("notFound.title")}
          action={<Button label={t("notFound.home")} onPress={() => router.replace("/")} fullWidth />}
        />
      </View>
    </>
  );
}

export default NotFoundScreen;
