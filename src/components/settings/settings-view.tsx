"use client";

import { useState, useTransition, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { signOut, useSession } from "next-auth/react";
import { clearLegacyBookingState } from "@/lib/booking-state";
import {
  UserAccountData,
  deleteOwnAccount,
  updateUserAvatar,
  updateUserProfile,
} from "@/app/actions/account";
import { changePassword } from "@/app/actions/auth";
import { useLocale } from "@/i18n/locale-provider";
import { getNetworkErrorMessage } from "@/lib/network-status";
import { notify } from "@/lib/toast";
import { CityCombobox } from "@/components/common/city-combobox";
import { ProfileTagEditor } from "@/components/settings/profile-tag-editor";
import { ImageCropperDialog } from "@/components/common/image-cropper-dialog";
import { PatternCover } from "@/components/common/pattern-cover";
import { UserAvatar } from "@/components/common/user-avatar";
import { getLastNonSettingsPath } from "@/components/common/route-history-tracker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  User,
  Palette,
  Globe2,
  Shield,
  Upload,
  CheckCircle2,
  KeyRound,
  LogOut,
  ExternalLink,
  ArrowRight,
  ArrowLeft,
  Trash2,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import { ThemeDto } from "@/lib/theme-constants";
import rbStyles from "@/components/common/react-bits-adaptations.module.css";

interface SettingsViewProps {
  initialData: UserAccountData;
  initialTab?: string;
  availableThemes?: ThemeDto[];
}

function getCurrentProfileCoverAspectRatio(): number {
  const main = document.querySelector("main");
  if (!main) return 16 / 9;

  const rootFontSize = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const mainStyle = getComputedStyle(main);
  const horizontalPadding =
    Number.parseFloat(mainStyle.paddingInlineStart) + Number.parseFloat(mainStyle.paddingInlineEnd);
  const mainContentWidth = main.getBoundingClientRect().width - horizontalPadding;
  const profileCoverWidth = Math.max(0, Math.min(mainContentWidth, 64 * rootFontSize) - 2);
  const profileCoverHeight = (window.matchMedia("(min-width: 640px)").matches ? 16 : 12) * rootFontSize;
  return profileCoverWidth / profileCoverHeight;
}

export function SettingsView({
  initialData,
  initialTab = "profile",
  availableThemes = [],
}: SettingsViewProps) {
  const { locale, setLocale, t } = useLocale();
  const isAr = locale === "ar";
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const { update: updateSession } = useSession();

  const [activeTab, setActiveTab] = useState<string>(() => {
    if (initialTab === "themes" || initialTab === "appearance") return "themes";
    if (initialTab === "language") return "language";
    if (initialTab === "privacy" || initialTab === "security") return "privacy";
    return "profile";
  });

  const [userData] = useState(initialData.user);
  const [isPending, startTransition] = useTransition();
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [isDeletingAccount, startDeleteTransition] = useTransition();

  // Profile Form States
  const [name, setName] = useState(userData.name || "");
  const [city, setCity] = useState(userData.city || "");
  const [age, setAge] = useState(userData.age ? String(userData.age) : "");
  const [bio, setBio] = useState(userData.bio || "");
  const [studyLevel, setStudyLevel] = useState(userData.studyLevel || "");
  const [institution, setInstitution] = useState(userData.institution || "");
  const [interests, setInterests] = useState<string[]>(userData.interests || []);
  const [skills, setSkills] = useState<string[]>(userData.skills || []);
  const [languages, setLanguages] = useState<string[]>(userData.languages || []);
  const [volunteerAreas, setVolunteerAreas] = useState<string[]>(userData.volunteerAreas || []);

  // Avatar & Cover States
  const [avatarUrl, setAvatarUrl] = useState(userData.image || "");
  const [coverUrl, setCoverUrl] = useState(userData.coverImage || "/patterns/girih.svg");
  const [coverImageWidth, setCoverImageWidth] = useState(userData.coverWidth);
  const [coverImageHeight, setCoverImageHeight] = useState(userData.coverHeight);
  const [isAvatarCropOpen, setIsAvatarCropOpen] = useState(false);
  const [rawAvatarSrc, setRawAvatarSrc] = useState<string | null>(null);
  const [isCoverCropOpen, setIsCoverCropOpen] = useState(false);
  const [rawCoverSrc, setRawCoverSrc] = useState<string | null>(null);
  const [coverAspect, setCoverAspect] = useState(16 / 9);

  // Security Form States
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");

  // Messaging & Friends Privacy States
  const [friendRequestPolicy, setFriendRequestPolicy] = useState<"EVERYONE" | "NOBODY">(
    userData.friendRequestPolicy || "EVERYONE",
  );
  const [showOnlineStatus, setShowOnlineStatus] = useState(Boolean(userData.showOnlineStatus));
  const [showFriendCount, setShowFriendCount] = useState(Boolean(userData.showFriendCount));
  const [isSavingPrivacy, setIsSavingPrivacy] = useState(false);

  const updatePrivacySettings = async (patch: {
    friendRequestPolicy?: "EVERYONE" | "NOBODY";
    showOnlineStatus?: boolean;
    showFriendCount?: boolean;
  }) => {
    setIsSavingPrivacy(true);
    try {
      const res = await fetch("/api/user/privacy", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        notify.error(t("privacySettings.saveFailed"));
        return;
      }
      notify.success(t("privacySettings.saved"));
      router.refresh();
    } catch (err) {
      if (getNetworkErrorMessage(err)) return;
      notify.error(t("privacySettings.saveFailed"));
    } finally {
      setIsSavingPrivacy(false);
    }
  };

  const handleTabChange = (tab: string) => {
    setActiveTab(tab);
    router.replace(`/settings?tab=${tab}`, { scroll: false });
  };

  const handleProfileSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedName = name.trim();
    const normalizedCity = city.trim();
    const normalizedAge = age
      .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
      .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
      .trim();
    const normalizedStudy = studyLevel.trim();
    const normalizedInstitution = institution.trim();

    startTransition(async () => {
      try {
        const formData = new FormData();
        formData.set("name", normalizedName);
        formData.set("city", normalizedCity);
        formData.set("age", normalizedAge);
        formData.set("bio", bio);
        formData.set("studyLevel", normalizedStudy);
        formData.set("institution", normalizedInstitution);
        formData.set("interests", JSON.stringify(interests));
        formData.set("skills", JSON.stringify(skills));
        formData.set("languages", JSON.stringify(languages));
        formData.set("volunteerAreas", JSON.stringify(volunteerAreas));

        const res = await updateUserProfile(formData, locale);
        if (res.success && res.user) {
          await updateSession({
            name: res.user.name,
            city: res.user.city,
            age: res.user.age,
            image: res.user.image,
          });
          notify.success(isAr ? "تم تحديث الملف الشخصي بنجاح" : "Profile updated successfully");
          router.push("/profile");
          router.refresh();
        } else {
          notify.error(res.error || (isAr ? "حدث خطأ أثناء الحفظ" : "Save failed"));
        }
      } catch (err) {
        if (getNetworkErrorMessage(err)) return;
        notify.error(isAr ? "تعذر حفظ التغييرات، حاول مجدداً" : "Failed to save profile changes");
      }
    });
  };

  const handleAvatarFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setRawAvatarSrc(reader.result as string);
      setIsAvatarCropOpen(true);
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleCoverFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setCoverAspect(getCurrentProfileCoverAspectRatio());
      setRawCoverSrc(reader.result as string);
      setIsCoverCropOpen(true);
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  useEffect(() => {
    if (!isCoverCropOpen) return;
    const updateAspect = () => setCoverAspect(getCurrentProfileCoverAspectRatio());
    window.addEventListener("resize", updateAspect);
    return () => window.removeEventListener("resize", updateAspect);
  }, [isCoverCropOpen]);

  const handleAvatarCropped = async (cropped: { file: File }) => {
    startTransition(async () => {
      try {
        const formData = new FormData();
        formData.append("file", cropped.file);
        formData.append("folder", "avatars");

        const res = await fetch("/api/upload", { method: "POST", body: formData });
        const data = (await res.json()) as {
          url?: string;
          publicId?: string;
          uploadProof?: string;
          error?: string;
        };
        if (!res.ok || !data.url || !data.uploadProof) {
          notify.error(data.error || (isAr ? "فشل رفع الصورة" : "Photo upload failed"));
          return;
        }
        const avatarRes = await updateUserAvatar(
          { imageUrl: data.url, imagePublicId: data.publicId ?? null, uploadProof: data.uploadProof },
          locale,
        );
        if (!avatarRes.success) {
          notify.error(avatarRes.error || (isAr ? "فشل حفظ الصورة الشخصية" : "Failed to save profile photo"));
          return;
        }
        setAvatarUrl(data.url);
        await updateSession({ image: data.url });
        router.refresh();
        notify.success(isAr ? "تم تحديث الصورة الشخصية" : "Profile photo updated");
      } catch (err) {
        if (getNetworkErrorMessage(err)) return;
        notify.error(isAr ? "فشل رفع الصورة" : "Photo upload failed");
      }
    });
  };

  const handleCoverCropped = async (cropped: { file: File }) => {
    startTransition(async () => {
      try {
        const formData = new FormData();
        formData.append("file", cropped.file);
        formData.append("folder", "covers");

        const res = await fetch("/api/upload", { method: "POST", body: formData });
        const data = (await res.json()) as {
          url?: string;
          publicId?: string;
          imageWidth?: number;
          imageHeight?: number;
          uploadProof?: string;
          error?: string;
        };
        if (!res.ok || !data.url || !data.uploadProof) {
          notify.error(data.error || (isAr ? "فشل رفع الغلاف" : "Cover upload failed"));
          return;
        }
        const prefRes = await fetch("/api/user/preferences", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            uploadProof: data.uploadProof,
          }),
        });
        if (!prefRes.ok) {
          notify.error(isAr ? "فشل حفظ الغلاف" : "Failed to save cover");
          return;
        }
        setCoverUrl(data.url);
        setCoverImageWidth(data.imageWidth ?? null);
        setCoverImageHeight(data.imageHeight ?? null);
        router.refresh();
        notify.success(isAr ? "تم تحديث الغلاف بنجاح" : "Cover updated successfully");
      } catch (err) {
        if (getNetworkErrorMessage(err)) return;
        notify.error(isAr ? "فشل رفع الغلاف" : "Cover upload failed");
      }
    });
  };

  const handleSelectDefaultCover = async (path: string) => {
    try {
      const res = await fetch("/api/user/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ coverImage: path, coverImagePublicId: null, coverWidth: null, coverHeight: null }),
      });
      if (!res.ok) {
        notify.error(isAr ? "فشل تحديث الغلاف" : "Failed to update cover");
        return;
      }
      setCoverUrl(path);
      setCoverImageWidth(null);
      setCoverImageHeight(null);
      router.refresh();
      notify.success(isAr ? "تم تعيين الغلاف الافتراضي" : "Default cover set");
    } catch (err) {
      if (getNetworkErrorMessage(err)) return;
      notify.error(isAr ? "فشل تحديث الغلاف" : "Failed to update cover");
    }
  };

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword) {
      notify.error(isAr ? "يرجى إدخال كلمة المرور الحالية" : "Current password required");
      return;
    }
    if (newPassword.length < 8) {
      notify.error(isAr ? "يجب أن تتكون كلمة المرور من 8 أحرف على الأقل" : "Password must be at least 8 chars");
      return;
    }
    if (newPassword !== confirmNewPassword) {
      notify.error(isAr ? "كلمتا المرور غير متطابقتين" : "Passwords do not match");
      return;
    }

    startTransition(async () => {
      const formData = new FormData();
      formData.set("currentPassword", currentPassword);
      formData.set("newPassword", newPassword);
      formData.set("confirmNewPassword", confirmNewPassword);

      const res = await changePassword(formData, locale);
      if (res.success) {
        if (res.sessionRotationProof) {
          await updateSession({ sessionRotationProof: res.sessionRotationProof });
        }
        setCurrentPassword("");
        setNewPassword("");
        setConfirmNewPassword("");
        notify.success(isAr ? "تم تغيير كلمة المرور بنجاح" : "Password changed successfully");
      } else {
        notify.error(res.error || (isAr ? "فشل تغيير كلمة المرور" : "Failed to change password"));
      }
    });
  };

  const handleDeleteOwnAccount = () => {
    startDeleteTransition(async () => {
      const result = await deleteOwnAccount();
      if (!result.success) {
        notify.error(t("account.deleteAccountFailed"));
        return;
      }

      clearLegacyBookingState();
      setDeleteDialogOpen(false);
      await signOut({ callbackUrl: "/login" });
    });
  };

  const [backPath, setBackPath] = useState("/");

  useEffect(() => {
    // shortcut: In-memory tracker resets to "/" on full page reload.
    // Upgrade path: Store and validate a `?from=` query parameter.
    const frame = requestAnimationFrame(() => setBackPath(getLastNonSettingsPath()));
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div className={`${rbStyles.animatedContent} space-y-8`} data-testid="settings-view-container" data-rb="AnimatedContent">
      {/* Back Link to Last Non-Settings Page */}
      <div>
        <Link
          href={backPath}
          data-testid="settings-back-link"
          className="inline-flex items-center gap-2 text-xs sm:text-sm font-heading font-medium text-muted-foreground hover:text-foreground transition-colors group"
        >
          {isAr ? (
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
          ) : (
            <ArrowLeft className="size-4 transition-transform group-hover:-translate-x-0.5" />
          )}
          <span>{isAr ? "الرجوع للصفحة السابقة" : "Back"}</span>
        </Link>
      </div>

      {/* Settings Header */}
      <div className="border-b border-border/60 pb-6">
        <h1 className="text-2xl sm:text-3xl font-heading font-bold text-foreground">
          {isAr ? "إعدادات الحساب والمظهر" : "Settings & Preferences"}
        </h1>
        <p className="text-muted-foreground text-xs sm:text-sm mt-1">
          {isAr
            ? "تحكم في بياناتك الشخصية، السمة اللونية، اللغة، وإعدادات الخصوصية والأمان"
            : "Manage your personal profile, color themes, display language, and privacy settings"}
        </p>
      </div>

      <div className="flex flex-col lg:flex-row gap-8 items-start">
        {/* Left Side Navigation (Desktop) & Sticky Segmented Bar (Mobile) */}
        <aside className="w-full min-w-0 shrink-0 lg:sticky lg:top-24 lg:w-64">
          <nav
            role="tablist"
            className="flex min-w-0 gap-1.5 overflow-x-auto rounded-2xl border border-border/80 bg-card/70 p-1.5 shadow-sm backdrop-blur-xl no-scrollbar lg:flex-col"
          >
            {[
              { id: "profile", label: isAr ? "تعديل الملف" : "Edit Profile", icon: User },
              { id: "themes", label: isAr ? "السمات" : "Themes", icon: Palette },
              { id: "language", label: isAr ? "اللغة" : "Language", icon: Globe2 },
              { id: "privacy", label: isAr ? "الخصوصية والأمان" : "Privacy & Security", icon: Shield },
            ].map((item) => {
              const Icon = item.icon;
              const isSelected = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  role="tab"
                  id={`tab-${item.id}-btn`}
                  aria-selected={isSelected}
                  data-testid={`settings-tab-${item.id}-btn`}
                  onClick={() => handleTabChange(item.id)}
                  className={`flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-3 text-xs font-heading font-semibold transition-all whitespace-nowrap sm:px-4 sm:text-sm ${
                    isSelected
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                  }`}
                >
                  <Icon className="size-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Content Panel */}
        <div className="flex-1 w-full min-w-0">
          {/* TAB 1: EDIT PROFILE */}
          {activeTab === "profile" && (
            <div
              id="settings-profile-section"
              data-testid="settings-profile-section"
              data-cover-crop-aspect={coverAspect}
              className="min-w-0 space-y-8 overflow-hidden rounded-3xl border border-border/80 bg-card/90 p-5 shadow-sm sm:bg-card/60 sm:p-10 sm:backdrop-blur-xl"
            >
              <div>
                <h2 className="break-words text-xl font-heading font-bold text-foreground">
                  {isAr ? "الملف الشخصي والصور" : "Personal Profile & Imagery"}
                </h2>
                <p className="mt-0.5 break-words text-xs text-muted-foreground sm:text-sm">
                  {isAr
                    ? "حدّث صورتك الشخصية، غلاف حسابك، وبياناتك الشخصية والأكاديمية"
                    : "Update your avatar, profile cover banner, and academic background"}
                </p>
              </div>

              {/* Cover Banner Selection */}
              <div className="space-y-4">
                <Label className="text-xs font-semibold text-foreground">
                  {isAr ? "غلاف الملف الشخصي" : "Profile Cover"}
                </Label>
                <div data-testid="settings-cover-preview" className="relative start-1/2 h-48 w-[min(calc(100%+2.5rem),64rem)] -translate-x-1/2 overflow-hidden rounded-2xl border border-border/70 bg-muted/40 sm:h-64 sm:w-[min(calc(100%+5rem),64rem)] rtl:translate-x-1/2">
                  <PatternCover coverUrl={coverUrl} alt="Cover" imageWidth={coverImageWidth} imageHeight={coverImageHeight} />
                  <div className="absolute inset-0 bg-black/30 flex items-center justify-center gap-3 opacity-90 hover:opacity-100 transition-opacity">
                    <label className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-card/90 backdrop-blur text-foreground text-xs font-semibold hover:bg-card">
                      <Upload className="size-3.5 text-primary" />
                      <span>{isAr ? "رفع غلاف مخصص" : "Upload Custom"}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={handleCoverFile}
                      />
                    </label>
                  </div>
                </div>

                {/* Default Cover Option */}
                <div className="flex min-w-0 flex-col items-start gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-0.5">
                    <span className="text-xs font-semibold text-foreground block">
                      {isAr ? "الغلاف الافتراضي" : "Default Pattern Cover"}
                    </span>
                    <span className="block break-words text-[11px] text-muted-foreground">
                      {isAr ? "نمط هندسي إسلامي يتغير لونه تلقائياً مع السمة" : "Islamic geometric pattern automatically matching active theme"}
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant={coverUrl === "/patterns/girih.svg" ? "secondary" : "outline"}
                    size="sm"
                    onClick={() => handleSelectDefaultCover("/patterns/girih.svg")}
                    data-testid="default-cover-btn"
                    className="min-h-10 max-w-full min-w-0 whitespace-normal rounded-xl px-3 text-start text-xs font-heading font-medium sm:w-auto"
                  >
                    {isAr ? "استخدام النمط الافتراضي" : "Use Default Pattern"}
                  </Button>
                </div>
              </div>

              {/* Avatar Selection */}
              <div className="space-y-4 pt-4 border-t border-border/60">
                <Label className="text-xs font-semibold text-foreground">
                  {isAr ? "الصورة الشخصية" : "Profile Avatar"}
                </Label>
                <div className="flex min-w-0 flex-wrap items-center gap-4 sm:gap-5">
                  <div className="relative rounded-full border-2 border-border overflow-hidden bg-muted/40 shrink-0">
                    <UserAvatar
                      id={userData.id}
                      src={avatarUrl}
                      name={userData.name}
                      email={userData.email}
                      size="2xl"
                      shape="circle"
                    />
                  </div>

                  <label className="inline-flex min-h-11 min-w-0 max-w-full cursor-pointer items-center gap-2 rounded-xl border border-border/80 bg-card px-3 py-2.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted/50 sm:px-4">
                    <Upload className="size-3.5 shrink-0 text-primary" />
                    <span className="min-w-0 break-words">{isAr ? "تغيير الصورة الشخصية" : "Change Avatar"}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={handleAvatarFile}
                    />
                  </label>
                </div>
              </div>

              {/* Main Profile Info Form */}
              <form onSubmit={handleProfileSubmit} className="space-y-5 pt-4 border-t border-border/60">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="settings-name" className="text-xs font-semibold">{isAr ? "الاسم الكامل" : "Full Name"}</Label>
                    <Input
                      id="settings-name"
                      data-testid="settings-name-input"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      onBlur={(e) => setName(e.target.value.trim())}
                      placeholder={isAr ? "الاسم الكامل" : "Full name"}
                      className="mt-1.5 min-h-12 h-12 rounded-xl px-4 py-3 text-base md:text-sm placeholder:text-base md:placeholder:text-sm"
                      required
                    />
                  </div>

                  <div>
                    <Label htmlFor="b-city" className="text-xs font-semibold">{isAr ? "المدينة" : "City"}</Label>
                    <div className="mt-1.5">
                      <CityCombobox
                        value={city}
                        onChange={setCity}
                        locale={locale}
                        placeholder={isAr ? "اختر مدينتك..." : "Select city..."}
                        className="min-h-12 h-12 rounded-xl px-4 py-3 text-base md:text-sm"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="settings-age" className="text-xs font-semibold">{isAr ? "العمر" : "Age"}</Label>
                    <Input
                      id="settings-age"
                      data-testid="settings-age-input"
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      value={age}
                      onChange={(e) => setAge(e.target.value)}
                      onBlur={(e) =>
                        setAge(
                          e.target.value
                            .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
                            .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
                            .trim(),
                        )
                      }
                      placeholder={isAr ? "مثال: 22" : "e.g. 22"}
                      className="mt-1.5 min-h-12 h-12 rounded-xl px-4 py-3 text-base md:text-sm placeholder:text-base md:placeholder:text-sm"
                    />
                  </div>

                  <div>
                    <Label htmlFor="settings-studylevel" className="text-xs font-semibold">{isAr ? "المستوى الدراسي" : "Study Level"}</Label>
                    <Input
                      id="settings-studylevel"
                      data-testid="settings-studylevel-input"
                      value={studyLevel}
                      onChange={(e) => setStudyLevel(e.target.value)}
                      onBlur={(e) => setStudyLevel(e.target.value.trim())}
                      placeholder={isAr ? "مثال: بكالوريا، ماستر، إجازة..." : "e.g. Master, Bachelor..."}
                      className="mt-1.5 min-h-12 h-12 rounded-xl px-4 py-3 text-base md:text-sm placeholder:text-base md:placeholder:text-sm"
                    />
                  </div>
                </div>

                <div>
                  <Label htmlFor="settings-institution" className="text-xs font-semibold">{isAr ? "المؤسسة التعليمية" : "Institution"}</Label>
                  <Input
                    id="settings-institution"
                    data-testid="settings-institution-input"
                    value={institution}
                    onChange={(e) => setInstitution(e.target.value)}
                    onBlur={(e) => setInstitution(e.target.value.trim())}
                    placeholder={isAr ? "مثال: جامعة محمد الخامس..." : "e.g. Mohammed V University..."}
                    className="mt-1.5 min-h-12 h-12 rounded-xl px-4 py-3 text-base md:text-sm placeholder:text-base md:placeholder:text-sm"
                  />
                </div>

                <div>
                  <Label htmlFor="settings-bio" className="text-xs font-semibold">{isAr ? "نبذة قصيرة" : "Short Bio"}</Label>
                  <Textarea
                    id="settings-bio"
                    data-testid="settings-bio-input"
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    rows={4}
                    maxLength={280}
                    placeholder={isAr ? "بضع كلمات عن أهدافك وطموحاتك..." : "A few words about your goals..."}
                    className="mt-1.5 min-h-28 rounded-xl px-4 py-3 text-base md:text-sm placeholder:text-base md:placeholder:text-sm resize-none"
                  />
                </div>

                {/* Tag Editors */}
                <div className="pt-4 space-y-4">
                  <ProfileTagEditor
                    label={isAr ? "الاهتمامات" : "Interests"}
                    tags={interests}
                    onChange={setInterests}
                    maxTags={8}
                    maxTagLength={30}
                    placeholder={isAr ? "أضف اهتماماً..." : "Add interest..."}
                    testIdPrefix="settings-interests"
                  />

                  <ProfileTagEditor
                    label={isAr ? "المهارات" : "Skills"}
                    tags={skills}
                    onChange={setSkills}
                    maxTags={8}
                    maxTagLength={30}
                    placeholder={isAr ? "أضف مهارة..." : "Add skill..."}
                    testIdPrefix="settings-skills"
                  />

                  <ProfileTagEditor
                    label={isAr ? "اللغات" : "Languages"}
                    tags={languages}
                    onChange={setLanguages}
                    maxTags={6}
                    maxTagLength={30}
                    placeholder={isAr ? "أضف لغة..." : "Add language..."}
                    testIdPrefix="settings-languages"
                  />

                  <ProfileTagEditor
                    label={isAr ? "مجالات التطوع" : "Volunteer Areas"}
                    tags={volunteerAreas}
                    onChange={setVolunteerAreas}
                    maxTags={6}
                    maxTagLength={30}
                    placeholder={isAr ? "أضف مجالاً..." : "Add area..."}
                    testIdPrefix="settings-volunteer"
                  />
                </div>

                <div className="flex justify-end pt-4">
                  <Button
                    type="submit"
                    disabled={isPending}
                    data-testid="settings-save-profile-btn"
                    className="min-h-11 max-w-full whitespace-normal rounded-xl px-5 text-center font-heading text-xs font-semibold sm:px-8 sm:text-sm"
                  >
                    {isPending ? (isAr ? "جاري الحفظ..." : "Saving...") : isAr ? "حفظ التغييرات" : "Save Changes"}
                  </Button>
                </div>
              </form>
            </div>
          )}

          {/* TAB 2: THEMES (Exactly 4 Themes) */}
          {activeTab === "themes" && (
            <div
              id="settings-themes-section"
              data-testid="settings-themes-section"
              className="p-6 sm:p-10 rounded-3xl border border-border/80 bg-card/60 backdrop-blur-xl shadow-sm space-y-8"
            >
              <div>
                <h2 className="text-xl font-heading font-bold text-foreground">
                  {isAr ? "السمات والمظهر البصري" : "Themes & Appearance"}
                </h2>
                <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                  {isAr
                    ? "اختر السمة البصرية المفضلة لديك من بين الأنماط الرسمية الأربعة"
                    : "Select your preferred visual appearance from the four official themes"}
                </p>
              </div>

              {/* Themes Card Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                {((availableThemes && availableThemes.length > 0)
                  ? availableThemes
                  : [
                      {
                        id: "light",
                        slug: "light",
                        nameAr: "فاتح",
                        nameEn: "Light",
                        mode: "light" as const,
                        tokens: {
                          "--background": "#ffffff",
                          "--foreground": "#1a1a1a",
                          "--heading": "#1a1a1a",
                          "--primary": "#0a5417",
                          "--title-secondary": "#b8860b",
                        },
                      },
                      {
                        id: "sunset",
                        slug: "sunset",
                        nameAr: "غروب",
                        nameEn: "Sunset",
                        mode: "light" as const,
                        tokens: {
                          "--background": "#fbf4eb",
                          "--foreground": "#3e2723",
                          "--heading": "#3e2723",
                          "--primary": "#c85a17",
                          "--title-secondary": "#d97706",
                        },
                      },
                      {
                        id: "amoled",
                        slug: "amoled",
                        nameAr: "Amoled",
                        nameEn: "Amoled",
                        mode: "dark" as const,
                        tokens: {
                          "--background": "#000000",
                          "--foreground": "#f5f5f5",
                          "--heading": "#22c55e",
                          "--primary": "#22c55e",
                          "--title-secondary": "#eab308",
                        },
                      },
                      {
                        id: "black",
                        slug: "black",
                        nameAr: "أسود",
                        nameEn: "Black",
                        mode: "dark" as const,
                        tokens: {
                          "--background": "#111111",
                          "--foreground": "#f5f5f5",
                          "--heading": "#eab308",
                          "--primary": "#eab308",
                          "--title-secondary": "#22c55e",
                        },
                      },
                    ]
                ).map((th) => {
                  const slug = th.slug;
                  const displayName = isAr ? th.nameAr : th.nameEn;
                  const isDark = th.mode === "dark";
                  const tokens = (th.tokens as Record<string, string>) || {};
                  const bg = tokens["--background"] || (isDark ? "#111111" : "#ffffff");
                  const headingColor = tokens["--heading"] || tokens["--foreground"] || (isDark ? "#f5f5f5" : "#1a1a1a");
                  const primaryColor = tokens["--primary"] || (isDark ? "#eab308" : "#0a5417");
                  const secondaryColor = tokens["--title-secondary"] || tokens["--gold"] || (isDark ? "#22c55e" : "#b8860b");

                  const isCurrentTheme =
                    (slug === "light" && (!theme || theme === "light" || (typeof document !== "undefined" && document.documentElement.getAttribute("data-theme") === "light"))) ||
                    (typeof document !== "undefined" && document.documentElement.getAttribute("data-theme") === slug) ||
                    (slug === "black" && theme === "dark" && typeof document !== "undefined" && (!document.documentElement.getAttribute("data-theme") || document.documentElement.getAttribute("data-theme") === "black"));

                  return (
                    <button
                      key={slug}
                      type="button"
                      data-testid={`theme-card-${slug}`}
                      onClick={async () => {
                        setTheme(isDark ? "dark" : "light");
                        document.documentElement.setAttribute("data-theme", slug);
                        try {
                          localStorage.setItem("ihyaa-theme", slug);
                          document.cookie = `ihyaa-theme=${slug}; path=/; max-age=31536000; SameSite=Lax`;
                          await fetch("/api/user/preferences", {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ theme: slug }),
                          });
                        } catch {}
                        notify.success(displayName);
                      }}
                      style={{
                        backgroundColor: bg,
                      }}
                      className={`theme-btn-hover relative text-start p-6 rounded-2xl border flex flex-col justify-between h-40 shadow-sm ${
                        isCurrentTheme
                          ? "border-primary ring-2 ring-primary/40 shadow-md shadow-primary/10"
                          : isDark
                            ? "border-white/15"
                            : "border-black/10"
                      }`}
                    >
                      <div className="flex items-center justify-between w-full">
                        <span
                          className="font-heading font-bold text-lg"
                          style={{ color: headingColor }}
                        >
                          {displayName}
                        </span>
                        {isCurrentTheme && (
                          <CheckCircle2 className="size-5 text-primary shrink-0" />
                        )}
                      </div>

                      <div className="flex items-center gap-2.5 pt-3 border-t border-black/10 dark:border-white/10 w-full">
                        <span
                          className="size-4 rounded-full shadow-sm"
                          style={{ backgroundColor: primaryColor }}
                        />
                        <span
                          className="size-4 rounded-full shadow-sm"
                          style={{ backgroundColor: secondaryColor }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: LANGUAGE (Only "العربية" and "English") */}
          {activeTab === "language" && (
            <div
              id="settings-language-section"
              data-testid="settings-language-section"
              className="p-6 sm:p-10 rounded-3xl border border-border/80 bg-card/60 backdrop-blur-xl shadow-sm space-y-8"
            >
              <div>
                <h2 className="text-xl font-heading font-bold text-foreground">
                  {isAr ? "اللغة المفضلة" : "Language Preferences"}
                </h2>
                <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                  {isAr
                    ? "اختر اللغة المعتمدة لعرض المحتوى والواجهة"
                    : "Choose your preferred interface and display language"}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-lg">
                {[
                  { code: "ar", label: "العربية" },
                  { code: "en", label: "English" },
                ].map((lang) => {
                  const isLangSelected = locale === lang.code;
                  return (
                    <button
                      key={lang.code}
                      type="button"
                      data-testid={`settings-lang-${lang.code}-btn`}
                      onClick={async () => {
                        setLocale(lang.code as "ar" | "en");
                        try {
                          localStorage.setItem("ihyaa-locale", lang.code);
                          document.cookie = `ihyaa-locale=${lang.code}; path=/; max-age=31536000; SameSite=Lax`;
                          await fetch("/api/user/preferences", {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ locale: lang.code }),
                          });
                        } catch {}
                        notify.success(lang.label);
                      }}
                      className={`p-5 rounded-2xl border text-start flex items-center justify-between font-heading font-bold text-base transition-all ${
                        isLangSelected
                          ? "border-primary bg-primary/10 text-primary ring-2 ring-primary/30"
                          : "border-border/70 hover:bg-muted/40 text-foreground"
                      }`}
                    >
                      <span>{lang.label}</span>
                      {isLangSelected && <CheckCircle2 className="size-5 text-primary" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 4: PRIVACY & DATA */}
          {activeTab === "privacy" && (
            <div
              id="settings-privacy-section"
              data-testid="settings-privacy-section"
              className="p-6 sm:p-10 rounded-3xl border border-border/80 bg-card/60 backdrop-blur-xl shadow-sm space-y-10"
            >
              <div>
                <h2 className="text-xl font-heading font-bold text-foreground">
                  {isAr ? "الخصوصية والأمان" : "Privacy & Security"}
                </h2>
                <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                  {isAr
                    ? "تغيير كلمة المرور، تصدير البيانات الشخصية، وإدارة سرية الحساب"
                    : "Change password, export account data, and review privacy options"}
                </p>
              </div>

              {/* Password Change Form */}
              <form onSubmit={handlePasswordSubmit} className="space-y-4 max-w-lg">
                <h3 className="text-sm font-heading font-bold text-foreground flex items-center gap-2">
                  <KeyRound className="size-4 text-primary" />
                  <span>{isAr ? "تغيير كلمة المرور" : "Change Password"}</span>
                </h3>

                <div>
                  <Label className="text-xs font-semibold">{isAr ? "كلمة المرور الحالية" : "Current Password"}</Label>
                  <Input
                    type="password"
                    data-testid="settings-current-password-input"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="mt-1.5 min-h-12 h-12 rounded-xl px-4 py-3 text-base md:text-sm placeholder:text-base md:placeholder:text-sm"
                  />
                </div>

                <div>
                  <Label className="text-xs font-semibold">{isAr ? "كلمة المرور الجديدة" : "New Password"}</Label>
                  <Input
                    type="password"
                    data-testid="settings-new-password-input"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="mt-1.5 min-h-12 h-12 rounded-xl px-4 py-3 text-base md:text-sm placeholder:text-base md:placeholder:text-sm"
                  />
                </div>

                <div>
                  <Label className="text-xs font-semibold">{isAr ? "تأكيد كلمة المرور الجديدة" : "Confirm New Password"}</Label>
                  <Input
                    type="password"
                    data-testid="settings-confirm-password-input"
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    className="mt-1.5 min-h-12 h-12 rounded-xl px-4 py-3 text-base md:text-sm placeholder:text-base md:placeholder:text-sm"
                  />
                </div>

                <Button
                  type="submit"
                  disabled={isPending}
                  data-testid="settings-update-password-btn"
                  className="rounded-xl font-heading font-semibold"
                >
                  {isPending ? (isAr ? "جاري التحديث..." : "Updating...") : isAr ? "تحديث كلمة المرور" : "Update Password"}
                </Button>
              </form>

              {/* Messaging & Friends Privacy */}
              <div className="pt-6 border-t border-border/60 space-y-5 max-w-xl" data-testid="settings-chat-privacy-block">
                <div>
                  <h3 className="text-sm font-heading font-bold text-foreground">
                    {t("privacySettings.heading")}
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {t("privacySettings.description")}
                  </p>
                </div>

                <div className="space-y-2">
                  <Label className="text-xs font-semibold">
                    {t("privacySettings.friendRequestPolicyLabel")}
                  </Label>
                  <Select
                    value={friendRequestPolicy}
                    disabled={isSavingPrivacy}
                    onValueChange={(value) => {
                      const next = value === "NOBODY" ? "NOBODY" : "EVERYONE";
                      setFriendRequestPolicy(next);
                      void updatePrivacySettings({ friendRequestPolicy: next });
                    }}
                  >
                    <SelectTrigger data-testid="privacy-friend-request-policy" className="max-w-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="EVERYONE">{t("privacySettings.policyEveryone")}</SelectItem>
                      <SelectItem value="NOBODY">{t("privacySettings.policyNobody")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-center justify-between gap-4 rounded-2xl border border-border/70 bg-background/40 p-4">
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-xs sm:text-sm font-semibold text-foreground">
                      {t("privacySettings.showOnlineStatusLabel")}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {t("privacySettings.showOnlineStatusHint")}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={showOnlineStatus}
                    aria-label={t("privacySettings.showOnlineStatusLabel")}
                    data-testid="privacy-show-online-toggle"
                    disabled={isSavingPrivacy}
                    onClick={() => {
                      const next = !showOnlineStatus;
                      setShowOnlineStatus(next);
                      void updatePrivacySettings({ showOnlineStatus: next });
                    }}
                    className={`flex h-7 w-12 shrink-0 items-center rounded-full border p-1 transition-colors ${
                      showOnlineStatus
                        ? "justify-end border-primary bg-primary"
                        : "justify-start border-border bg-muted"
                    }`}
                  >
                    <span className="size-5 rounded-full bg-background shadow-sm" />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-4 rounded-2xl border border-border/70 bg-background/40 p-4">
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-xs sm:text-sm font-semibold text-foreground">
                      {t("privacySettings.showFriendCountLabel")}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {t("privacySettings.showFriendCountHint")}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={showFriendCount}
                    aria-label={t("privacySettings.showFriendCountLabel")}
                    data-testid="privacy-show-friend-count-toggle"
                    disabled={isSavingPrivacy}
                    onClick={() => {
                      const next = !showFriendCount;
                      setShowFriendCount(next);
                      void updatePrivacySettings({ showFriendCount: next });
                    }}
                    className={`flex h-7 w-12 shrink-0 items-center rounded-full border p-1 transition-colors ${
                      showFriendCount
                        ? "justify-end border-primary bg-primary"
                        : "justify-start border-border bg-muted"
                    }`}
                  >
                    <span className="size-5 rounded-full bg-background shadow-sm" />
                  </button>
                </div>
              </div>

              {/* Data Inquiries Notice */}
              <div className="pt-6 border-t border-border/60 space-y-2">
                <h3 className="text-sm font-heading font-bold text-foreground">
                  {isAr ? "البيانات الشخصية والخصوصية" : "Personal Data & Privacy"}
                </h3>
                <p className="text-xs text-muted-foreground max-w-xl">
                  {isAr
                    ? "وفقاً لسياسة الخصوصية، يمكنك طلب نسخة من بياناتك أو تصحيحها بالتواصل مع إدارة البرنامج. يمكنك حذف حسابك مباشرة من هذا القسم."
                    : "You may request a copy of your data or corrections by contacting the program administrators. You can delete your account directly from this section."}
                </p>
              </div>

              <div className="pt-6 border-t border-border/60 space-y-2">
                <h3 className="text-sm font-heading font-bold text-destructive">
                  {t("account.deleteAccountTitle")}
                </h3>
                <p className="text-xs text-muted-foreground max-w-xl">
                  {t("account.deleteAccountDescription")}
                </p>
                <Button
                  type="button"
                  variant="destructive"
                  data-testid="settings-delete-account-btn"
                  disabled={isDeletingAccount}
                  onClick={() => setDeleteDialogOpen(true)}
                  className="mt-2 rounded-xl font-heading font-semibold text-xs gap-2"
                >
                  <Trash2 className="size-4" />
                  <span>{t("account.deleteAccountAction")}</span>
                </Button>
              </div>

              {/* Legal Links */}
              <div className="pt-6 border-t border-border/60 flex flex-wrap gap-4 text-xs">
                <Link
                  href="/privacy"
                  className="text-primary hover:underline font-semibold inline-flex items-center gap-1"
                >
                  <span>{isAr ? "سياسة الخصوصية" : "Privacy Policy"}</span>
                  <ExternalLink className="size-3" />
                </Link>
                <Link
                  href="/terms"
                  className="text-primary hover:underline font-semibold inline-flex items-center gap-1"
                >
                  <span>{isAr ? "شروط الخدمة والاستخدام" : "Terms of Service"}</span>
                  <ExternalLink className="size-3" />
                </Link>
              </div>

              {/* Sign Out */}
              <div className="pt-6 border-t border-border/60 flex justify-end">
                <Button
                  type="button"
                  variant="destructive"
                  onClick={() => {
                    clearLegacyBookingState();
                    signOut({ callbackUrl: "/login" });
                  }}
                  data-testid="settings-signout-btn"
                  className="rounded-xl font-heading font-semibold text-xs gap-2"
                >
                  <LogOut className="size-4" />
                  <span>{isAr ? "تسجيل الخروج من الحساب" : "Sign Out"}</span>
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>

      <Dialog
        open={deleteDialogOpen}
        onOpenChange={(open) => {
          if (!isDeletingAccount) setDeleteDialogOpen(open);
        }}
      >
        <DialogContent
          data-testid="settings-delete-account-dialog"
          closeLabel={t("common.close")}
          className="rounded-2xl sm:max-w-md"
        >
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <Trash2 className="size-5" />
              {t("account.deleteAccountConfirmTitle")}
            </DialogTitle>
            <DialogDescription>{t("account.deleteAccountConfirmDescription")}</DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              data-testid="settings-delete-account-cancel"
              disabled={isDeletingAccount}
              onClick={() => setDeleteDialogOpen(false)}
            >
              {t("account.deleteAccountCancel")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              data-testid="settings-delete-account-confirm"
              disabled={isDeletingAccount}
              onClick={handleDeleteOwnAccount}
            >
              {isDeletingAccount ? t("account.deleteAccountDeleting") : t("account.deleteAccountConfirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cropper Dialogs */}
      {rawAvatarSrc && (
        <ImageCropperDialog
          open={isAvatarCropOpen}
          onOpenChange={(open) => {
            setIsAvatarCropOpen(open);
            if (!open) setRawAvatarSrc(null);
          }}
          imageSrc={rawAvatarSrc}
          cropShape="round"
          aspect={1}
          onCropComplete={handleAvatarCropped}
        />
      )}

      {rawCoverSrc && (
        <ImageCropperDialog
          key={`cover-${coverAspect}`}
          open={isCoverCropOpen}
          onOpenChange={(open) => {
            setIsCoverCropOpen(open);
            if (!open) setRawCoverSrc(null);
          }}
          imageSrc={rawCoverSrc}
          aspect={coverAspect}
          onCropComplete={handleCoverCropped}
        />
      )}
    </div>
  );
}
