import React from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useRouter } from "expo-router";
import { MaterialIcons } from "@expo/vector-icons";
import { ApiHelper, CachedData, PersonInterface, screenNavigationProps } from "../src/helpers";
import { findHouseholdGuest } from "../src/helpers/GuestMatchHelper";
import Header from "../src/components/Header";
import Subheader from "../src/components/Subheader";
import { useAppTheme } from "../src/theme";
import { Button, Card, Screen, TextField } from "../src/components/ui";

interface Props { navigation: screenNavigationProps }

const AddGuest = (props: Props) => {
  const { t } = useTranslation();
  const theme = useAppTheme();
  const router = useRouter();
  const [firstName, setFirstName] = React.useState("");
  const [lastName, setLastName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [firstNameError, setFirstNameError] = React.useState("");
  const [lastNameError, setLastNameError] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [submitFailed, setSubmitFailed] = React.useState(false);

  const addGuest = () => {
    const first = firstName.trim();
    const last = lastName.trim();
    setFirstNameError(first === "" ? t("addGuest.enterFirstName") : "");
    setLastNameError(last === "" ? t("addGuest.enterLastName") : "");
    if (first === "" || last === "") return;

    setSubmitting(true);
    setSubmitFailed(false);
    getOrCreatePerson(first, last)
      .then(person => {
        const listed = CachedData.householdMembers.some(m => m.id === person.id);
        if (person.membershipStatus !== "Member") {
          person.isGuest = true;
          if (person.id) CachedData.checkinTypes[person.id] = "guest";
        }
        if (!listed) CachedData.householdMembers.push(person);
        router.push("/household");
      })
      .catch(() => {
        setSubmitFailed(true);
      })
      .finally(() => setSubmitting(false));
  };

  const getOrCreatePerson = async (firstname: string, lastname: string) => {
    const fullName = firstname + " " + lastname;
    let person: PersonInterface | null = await searchForGuest(firstname, lastname);
    if (person === null) {
      const contactInfo = email.trim() ? { email: email.trim() } : {};
      person = { householdId: CachedData.householdId, name: { display: fullName, first: firstname, last: lastname }, contactInfo };
      if (CachedData.device) {
        const saved = await ApiHelper.post("/people/stationGuest", { first: firstname, last: lastname, householdId: CachedData.householdId, email: email.trim() }, "MembershipApi");
        if (!saved?.id) throw new Error("Guest not saved");
        return { ...person, id: saved.id };
      }
      const data = await ApiHelper.post("/people", [person], "MembershipApi");
      if (data && data.length > 0) person.id = data[0].id;
    }
    return person;
  };

  // Read the household again so a guest saved by an earlier attempt is not added twice.
  const searchForGuest = async (firstname: string, lastname: string) => {
    if (!CachedData.householdId) return null;
    const people: PersonInterface[] = await ApiHelper.get("/people/household/" + CachedData.householdId, "MembershipApi");
    if (!Array.isArray(people)) throw new Error("Invalid household response");
    return findHouseholdGuest(firstname, lastname, CachedData.householdId, people);
  };

  const footer = (
    <View style={{ gap: theme.spacing.sm }}>
      {submitFailed && (
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: theme.spacing.sm, backgroundColor: theme.colors.dangerBg, borderRadius: theme.radius.md, padding: theme.spacing.md }}>
          <MaterialIcons name="error-outline" size={20} color={theme.colors.danger} />
          <Text style={{ fontSize: 15, fontFamily: theme.fonts.medium, color: theme.colors.danger }}>{t("addGuest.addFailed")}</Text>
        </View>
      )}
      <View style={{ flexDirection: "row", gap: theme.spacing.md }}>
        <Button label={t("common.cancel")} variant="ghost" size="lg" onPress={() => router.back()} style={{ flex: 1 }} />
        <Button label={t("addGuest.addButton")} size="xl" icon="person-add-alt" loading={submitting} onPress={addGuest} style={{ flex: 2 }} />
      </View>
    </View>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <Screen header={<Header navigation={props.navigation} prominentLogo={true} />} footer={footer} scroll={false}>
        <Subheader title={t("addGuest.title")} subtitle={t("addGuest.subtitle")} onBack={() => router.back()} />
        <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flex: 1 }}>
          <Card padding="xl">
            <TextField
              label={t("addGuest.firstName")}
              placeholder={String(t("addGuest.firstNamePlaceholder"))}
              value={firstName}
              onChangeText={value => {
                setFirstName(value);
                if (firstNameError) setFirstNameError("");
              }}
              error={firstNameError}
              size="lg"
              autoCapitalize="words"
              autoFocus
              returnKeyType="next"
              containerStyle={{ marginBottom: theme.spacing.lg }}
            />
            <TextField
              label={t("addGuest.lastName")}
              placeholder={String(t("addGuest.lastNamePlaceholder"))}
              value={lastName}
              onChangeText={value => {
                setLastName(value);
                if (lastNameError) setLastNameError("");
              }}
              error={lastNameError}
              size="lg"
              autoCapitalize="words"
              returnKeyType="next"
              containerStyle={{ marginBottom: theme.spacing.lg }}
            />
            <TextField
              label={t("addGuest.email")}
              placeholder={String(t("addGuest.emailPlaceholder"))}
              value={email}
              onChangeText={setEmail}
              size="lg"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="done"
              onSubmitEditing={addGuest}
            />
          </Card>
        </ScrollView>
      </Screen>
    </KeyboardAvoidingView>
  );
};

export default AddGuest;
