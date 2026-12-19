import React from "react";
import { FlatList, View } from "react-native";
import { loadLabelTemplates } from "../src/helpers/loadLabelTemplates";
import { useTranslation } from "react-i18next";
import { MaterialIcons } from "@expo/vector-icons";
import Animated, { FadeInDown } from "react-native-reanimated";
import { arrivalCounts } from "../src/helpers/Arrivals";
import { SessionHelper } from "../src/helpers/SessionHelper";
import { router, useFocusEffect } from "expo-router";
import Header from "../src/components/Header";
import Subheader from "../src/components/Subheader";
import { AnnouncementHelper, ApiHelper, CachedData, FirebaseHelper, screenNavigationProps, ServiceTimeHelper } from "../src/helpers";
import { useCheckinTheme } from "../src/context/CheckinThemeContext";
import { useAppTheme } from "../src/theme";
import { Button, EmptyState, ListRow, Screen, SkeletonList } from "../src/components/ui";

interface Props { navigation: screenNavigationProps }

const Services = (props: Props) => {
  const { t, i18n } = useTranslation();
  const theme = useAppTheme();
  const { loadTheme } = useCheckinTheme();
  const [isLoading, setIsLoading] = React.useState<boolean>(true);
  const [loadFailed, setLoadFailed] = React.useState(false);
  const [services, setServices] = React.useState([]);
  // Campuses are mastered in the membership module; resolve the campus name by id.
  const [campuses, setCampuses] = React.useState<any[]>([]);
  const [selectingId, setSelectingId] = React.useState<string | null>(null);
  const [notOpen, setNotOpen] = React.useState<string | null>(null);

  const [waiting, setWaiting] = React.useState<Map<string, number>>(new Map());
  useFocusEffect(React.useCallback(() => {
    if (!services.length || CachedData.stationMode !== "manned") return;
    let active = true;
    const refresh = () => {
      const scopes = services.map((service: { id: string }) => SessionHelper.arrivalScope(service.id)).filter(Boolean);
      arrivalCounts(scopes).then(counts => {
        if (active) setWaiting(counts);
      }).catch(() => { if (active) setWaiting(new Map()); });
    };
    refresh();
    const timer = setInterval(refresh, 30000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [services]));

  const loadData = () => {
    setIsLoading(true);
    setLoadFailed(false);
    ApiHelper.get("/campuses", "MembershipApi")
      .then(data => { setCampuses(Array.isArray(data) ? data : []); })
      .catch(error => { console.error("Error loading campuses:", error); });
    ApiHelper.get("/services", "AttendanceApi")
      .then(data => {
        setServices(data);
        setIsLoading(false);
      })
      .catch(error => {
        console.error("Error loading services:", error);
        setLoadFailed(true);
        setIsLoading(false);
      });
  };

  React.useEffect(() => {
    FirebaseHelper.addOpenScreenEvent("Services");
    if (CachedData.userChurch?.church?.id) {
      loadTheme(CachedData.userChurch.church.id);
    }
  }, []);

  const selectService = (serviceId: string) => {
    if (selectingId) return;
    setSelectingId(serviceId);

    // Publish the selection only once all required responses have succeeded.
    // A late response from a failed attempt must not overwrite a later service.
    Promise.all([
      ApiHelper.get("/servicetimes?serviceId=" + serviceId, "AttendanceApi"),
      ApiHelper.get("/groupservicetimes", "AttendanceApi"),
      ApiHelper.get("/groups", "MembershipApi"),
      ApiHelper.get("/checkin/settings", "AttendanceApi").catch(() => null),
      loadLabelTemplates(CachedData.userChurch?.church?.id)
    ])
      .then(([times, links, groups, settings, templates]) => {
        const serviceTimes = ServiceTimeHelper.sortByTime(times);
        const allClosed = serviceTimes.length > 0 && serviceTimes.every(st => st.checkinOpen === false);
        if (allClosed && CachedData.stationMode !== "checkout") {
          const opens = ServiceTimeHelper.getOpensLabel(serviceTimes, i18n.language);
          setNotOpen(opens ? t("services.checkinOpensAt", { time: opens }) : t("services.checkinNotOpen"));
          setSelectingId(null);
          return;
        }
        ServiceTimeHelper.attachGroups(serviceTimes, links, groups);
        CachedData.serviceId = serviceId;
        CachedData.serviceTimes = serviceTimes;
        CachedData.groupServiceTimes = links;
        CachedData.groups = groups;
        CachedData.gradePromotionDate = settings?.gradePromotionDate ?? null;
        CachedData.checkinAnnouncement = AnnouncementHelper.normalize(settings?.checkinAnnouncement);
        CachedData.labelTemplates = templates;
        router.replace(CachedData.home);
        setSelectingId(null);
      })
      .catch(error => {
        console.error("Error loading service data:", error);
        setSelectingId(null);
        setLoadFailed(true);
      });
  };

  const serviceSubtitle = (service: { id: string; campusId: string }) => {
    const count = waiting.get(SessionHelper.arrivalScope(service.id));
    const campus = campuses.find(c => c.id === service.campusId)?.name;
    return [campus, count ? t("arrivals.resume", { count }) : ""].filter(Boolean).join(" · ");
  };

  const getRow = ({ item, index }: { item: any; index: number }) => (
    <Animated.View entering={FadeInDown.duration(200).delay(Math.min(index, 8) * 40)}>
      <ListRow
        title={item.name}
        subtitle={serviceSubtitle(item)}
        left={
          <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: theme.colors.primarySoft, alignItems: "center", justifyContent: "center" }}>
            <MaterialIcons name="event" size={22} color={theme.colors.primary} />
          </View>
        }
        right={selectingId === item.id ? "spinner" : "chevron"}
        onPress={() => selectService(item.id)}
        style={{ marginBottom: theme.spacing.md }}
      />
    </Animated.View>
  );

  const getResults = () => {
    if (isLoading) return <SkeletonList rows={4} rowHeight={64} />;
    if (loadFailed) {
      return (
        <EmptyState
          icon="cloud-off"
          tone="warning"
          title={t("services.loadError")}
          action={<Button label={t("common.retry")} onPress={loadData} fullWidth />}
        />
      );
    }
    if (notOpen) {
      return (
        <EmptyState
          icon="schedule"
          tone="warning"
          title={notOpen}
          action={<Button label={t("common.back")} variant="outline" onPress={() => setNotOpen(null)} fullWidth />}
        />
      );
    }
    if (services.length === 0) {
      return (
        <EmptyState
          icon="event-busy"
          title={t("services.emptyTitle")}
          subtitle={t("services.emptySubtitle")}
          action={<Button label={t("common.retry")} variant="outline" onPress={loadData} fullWidth />}
        />
      );
    }
    return (
      <FlatList
        data={services}
        renderItem={getRow}
        keyExtractor={(item: any) => item.id.toString()}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: theme.spacing.xl }}
      />
    );
  };

  React.useEffect(loadData, []);

  return (
    <Screen header={<Header navigation={props.navigation} prominentLogo={true} />}>
      <Subheader compact title={t("services.title")} subtitle={t("services.subtitle")} />
      {getResults()}
    </Screen>
  );
};

export default Services;
