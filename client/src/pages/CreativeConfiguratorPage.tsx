import { modelInputGuidance } from "@shared/modelInputCompatibility";
import { ArtStyleInfluenceControl } from "@/components/ArtStyleInfluenceControl";
import { StudioRunBar } from "@/components/configurator/StudioRunBar";
import { TaskPromptField } from "@/components/TaskPromptField";
import { ProductCategoryContext } from "@/components/ProductCategoryContext";
import {
  learningHandoffSchema,
  type LearningOrigin,
} from "@shared/learningHandoff";
import { VisualSelect, ChoiceField } from "@/components/choices/VisualSelect";
import { PromptDefaultControls } from "@/components/PromptDefaultControls";
import { GenerationBrandContext } from "@/components/BrandPromptContext";
import { PromptDefaultsLink } from "@/components/PromptDefaultsLink";
import { usePromptDefaults } from "@/hooks/usePromptDefaults";
import { newCreativeDefaults } from "@shared/promptRegistry";
import {
  studioDraftKey,
  readStudioDraft,
  writeStudioDraft,
  removeStudioDraft,
} from "@/lib/studioDrafts";
import { StudioCategories } from "@/components/configurator/StudioCategories";
import { StudioFonts } from "@/components/configurator/StudioFonts";
import { StudioFilterTabs } from "@/components/configurator/StudioFilterTabs";
import {
  StudioJourney,
  StudioSummary,
  useStudioJourney,
} from "@/components/configurator/StudioJourney";
import {
  useStudioNavigation,
  scrollStudioChoices,
} from "@/components/configurator/studioNavigation";
import {
  StudioChoicePicker,
  studioThemeChoices,
  studioThemeGroups,
  studioStyleChoices,
} from "@/components/configurator/StudioChoicePicker";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation, useSearch } from "wouter";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  CircleHelp,
  Clapperboard,
  Coins,
  Copy,
  FolderOpen,
  Image,
  Layers3,
  Loader2,
  Palette,
  Save,
  Search,
  Settings2,
  Sparkles,
  WandSparkles,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { WorkspaceGate } from "@/components/WorkspaceGate";
import { useWorkspace } from "@/hooks/useWorkspace";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { ModelSettings } from "@/components/ModelPicker";
import { StudioPeople } from "@/components/configurator/StudioPeople";
import { StudioSources } from "@/components/configurator/StudioSources";
import { StudioProductFacts } from "@/components/configurator/StudioProductFacts";
import { StudioPreview } from "@/components/configurator/StudioPreview";
import { StudioLogos } from "@/components/configurator/StudioLogos";
import { ActionCredits } from "@/components/ActionCredits";
import { studioModelArtwork } from "@/components/configurator/studioArtwork";
import { ChoiceArt } from "@/components/configurator/ChoiceArt";
import {
  ConfigurationComparison,
  ModelComparison,
} from "@/components/configurator/Comparisons";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  selectedPeople,
  CREATIVE_ART_STYLES,
  CREATIVE_MOODS,
  CREATIVE_CHANNELS,
  CREATIVE_FORMATS,
  PROMOTION_TYPES,
  creativeSetupSchema,
  generationSetupIssues,
  outputCount,
  creativeImageOutputs,
  formatDetails,
  type CreativeSetup,
} from "@shared/creativeBuilder";
import { getCreativeTheme } from "@shared/creativeThemes";
import {
  generationModel,
  modelDefaults,
  referenceCapacity,
  requiresVideo,
  type ModelDefinition,
  type ModelOptions,
} from "@shared/modelCatalog";
import {
  videoSetupProblem,
  videoReferenceCount,
  activeVideoStatuses,
  videoSetupSchema,
  defaultVideoDirection,
  type VideoSetup,
  type VideoDirection,
} from "@shared/videoCreation";
import {
  configuratorSections,
  newConfiguration,
  readConfiguration,
  imageReferenceCount,
  modelCompatibility,
  videoWithModel,
  videoWithSources,
  type ConfigurationSnapshot,
  type ConfiguratorState,
} from "@shared/creativeConfigurator";
import "@/styles/configurator.css";

type Choice = {
  id: string;
  title: string;
  description: string;
  image?: string;
  art?: string;
  palette?: readonly string[];
  badge?: string;
  reason?: string;
  notice?: string;
  detail?: ReactNode;
  footer?: ReactNode;
};
const sectionIcons = [Layers3, Palette, WandSparkles, Sparkles, Settings2];
function Field({
  title,
  children,
  help,
}: {
  title: string;
  children: ReactNode;
  help?: string;
}) {
  return (
    <ChoiceField className="cfg-field">
      <span>{title}</span>
      {children}
      {help && <small>{help}</small>}
    </ChoiceField>
  );
}
export default function CreativeConfiguratorPage({
  initialKind,
}: {
  initialKind?: "image" | "video";
}) {
  const { organizationId } = useWorkspace();
  const { user } = useAuth();
  const params = new URLSearchParams(useSearch());
  const requestedVideoId = params.get("video");
  const plan = Number(params.get("plan"));
  return (
    <WorkspaceGate>
      <Configurator
        key={
          String(user?.id) +
          ":" +
          organizationId +
          ":" +
          (params.get("learning") ?? "") +
          ":" +
          (requestedVideoId ?? "") +
          ":" +
          (params.get("plan") ?? "")
        }
        learningId={params.get("learning")}
        initialKind={initialKind}
        requestedVideoId={requestedVideoId}
        initialPlanId={
          Number.isSafeInteger(plan) && plan > 0 ? plan : undefined
        }
        initialUgc={params.get("type") === "ugc"}
      />
    </WorkspaceGate>
  );
}
function Configurator({
  learningId,
  initialKind,
  requestedVideoId,
  initialPlanId,
  initialUgc,
}: {
  learningId?: string | null;
  initialKind?: "image" | "video";
  requestedVideoId: string | null;
  initialPlanId?: number;
  initialUgc: boolean;
}) {
  const studioRoot = useStudioNavigation();
  const { organizationId, membership } = useWorkspace();
  const promptDefaults = usePromptDefaults(organizationId ?? 0);
  const { user } = useAuth();
  const [, navigate] = useLocation();
  const scope = { organizationId: organizationId! };
  const scopeKey = "creative:" + user?.id + ":" + organizationId;
  const draftEntity = requestedVideoId
    ? `video:${requestedVideoId}`
    : initialPlanId
      ? `plan:${initialPlanId}`
      : learningId
        ? `learning:${learningId}`
        : "new";
  const draftKey = studioDraftKey(
    user?.id,
    organizationId,
    "creative",
    draftEntity
  );
  const restoredDraft = useRef(readStudioDraft(draftKey, readConfiguration));
  const restoredRevision = useRef(
    readStudioDraft(draftKey ? `${draftKey}:revision` : null, raw => {
      const value = JSON.parse(raw);
      return Number.isSafeInteger(value) ? value : null;
    })
  );
  const [resetToken, setResetToken] = useState(0);
  const [learning] = useState<LearningOrigin | null>(() => {
    if (!learningId || !organizationId || !/^[a-f0-9-]{36}$/.test(learningId))
      return null;
    try {
      const parsed = learningHandoffSchema.safeParse(
        JSON.parse(
          sessionStorage.getItem(
            `evokeloop:learning:${organizationId}:${learningId}`
          ) ?? "null"
        )
      );
      return parsed.success && parsed.data.organizationId === organizationId
        ? parsed.data
        : null;
    } catch {
      return null;
    }
  });
  const [config, setConfig] = useState<ConfiguratorState>(() => {
    const restored =
      (!requestedVideoId && restoredDraft.current) || newConfiguration();
    if (initialKind || requestedVideoId || initialUgc)
      restored.kind = requestedVideoId || initialUgc ? "video" : initialKind!;
    if (initialPlanId)
      restored.video = { ...restored.video, campaignPlanId: initialPlanId };
    if (initialUgc)
      restored.video = {
        ...restored.video,
        category: "ugc",
        direction: {
          ...(restored.video.direction ?? defaultVideoDirection),
          setting: "people",
        },
      };
    if (learning && !restoredDraft.current) {
      restored.image = {
        ...restored.image,
        name: "Historical evidence test",
        learningOrigin: learning,
        basePrompt: (
          restored.image.basePrompt +
          "\n\nTest hypothesis to review:\n" +
          learning.hypothesis
        ).slice(0, 8000),
      };
      restored.video = {
        ...restored.video,
        title: "Historical evidence test",
        learningOrigin: learning,
        prompt: learning.hypothesis,
      };
    }
    return restored;
  });
  const [section, setSection] = useState("type"),
    [category, setCategory] = useState("type");
  const defaultsApplied = useRef(false);
  const initialConfig = useRef(config);
  useEffect(() => {
    if (defaultsApplied.current || !promptDefaults.data) return;
    defaultsApplied.current = true;
    // A late response must not overwrite edits or a restored configuration.
    setConfig(current =>
      current === initialConfig.current &&
      !restoredDraft.current &&
      !learning &&
      !initialPlanId
        ? {
            ...current,
            image: newCreativeDefaults(current.image, promptDefaults.data!),
          }
        : current
    );
  }, [promptDefaults.data, learning, initialPlanId]);
  const [tab, setTab] = useState("all"),
    [search, setSearch] = useState(""),
    [maker, setMaker] = useState("all");
  const [capabilityOverrides, setCapabilityOverrides] = useState<
    Partial<Record<"image" | "video", string>>
  >({});
  const [maxCredits, setMaxCredits] = useState("");
  const [info, setInfo] = useState<Choice | null>(null),
    [confirm, setConfirm] = useState(false),
    [draftsOpen, setDraftsOpen] = useState(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [pendingImageJob, setPendingImageJob] = useState<number | null>(null);
  const [pendingVideoJob, setPendingVideoJob] = useState<string | null>(
    requestedVideoId
  );
  const [openedVideoId, setOpenedVideoId] = useState<string | null>(null);
  const videoOpened = !requestedVideoId || openedVideoId === requestedVideoId;
  const videoJobId = requestedVideoId ?? pendingVideoJob;
  const [savedSetups, setSavedSetups] = useState<
    Partial<Record<ConfiguratorState["kind"], string>>
  >({});
  const [savedImage, setSavedImage] = useState<{
    briefId: number;
    updatedAtMs: number;
  } | null>(null);
  const [savedVideo, setSavedVideo] = useState<{
    id: string;
    revision: number;
  } | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState<"models" | "builds" | null>(
    null
  );
  const [baseline, setBaseline] = useState<ConfigurationSnapshot | null>(null);
  const configRef = useRef(config);
  configRef.current = config;
  const canCreate = ["owner", "admin", "creator"].includes(
    membership?.role ?? ""
  );
  const options = trpc.creativeBuilder.options.useQuery(scope, {
    enabled: !!organizationId && canCreate,
  });
  const models = trpc.models.studioCatalog.useQuery(scope, {
    enabled: !!organizationId && canCreate,
    staleTime: 60000,
  });
  const assets = trpc.assetLibrary.studioList.useQuery(scope, {
    enabled: !!organizationId && canCreate,
  });
  const videos = trpc.video.list.useQuery(scope, {
    enabled: !!organizationId && canCreate,
  });
  const videoDetail = trpc.video.get.useQuery(
    { ...scope, id: videoJobId ?? "00000000-0000-4000-8000-000000000000" },
    {
      enabled: !!organizationId && canCreate && !!videoJobId,
      retry: false,
      refetchInterval: query =>
        query.state.data &&
        activeVideoStatuses.includes(query.state.data.status)
          ? 3000
          : false,
    }
  );
  useEffect(() => {
    if (!requestedVideoId) {
      setOpenedVideoId(null);
      return;
    }
    if (videoOpened || videoDetail.data?.id !== requestedVideoId) return;
    const job = videoDetail.data;
    const parsed = videoSetupSchema.safeParse(job.setup);
    if (!parsed.success) {
      setError("This video setup could not be opened. Start a new draft.");
      setOpenedVideoId(requestedVideoId);
      return;
    }
    const restored = videoWithSources(parsed.data);
    setConfig(previous => ({
      ...previous,
      kind: "video",
      video:
        restoredDraft.current && restoredRevision.current === job.revision
          ? restoredDraft.current.video
          : restored,
    }));
    if (restoredDraft.current && restoredRevision.current !== job.revision) {
      setError(
        "This saved video changed since your local edits. The current saved version was opened."
      );
      removeStudioDraft(draftKey ? `${draftKey}:url:video` : null);
    }
    rememberSaved("video", restored);
    setPendingVideoJob(requestedVideoId);
    setSavedVideo(
      job.status === "draft" ? { id: job.id, revision: job.revision } : null
    );
    setOpenedVideoId(requestedVideoId);
  }, [requestedVideoId, videoOpened, videoDetail.data]);
  useEffect(() => {
    if (!videoOpened) return;
    writeStudioDraft(draftKey, config);
    if (requestedVideoId)
      writeStudioDraft(
        draftKey ? `${draftKey}:revision` : null,
        savedVideo?.revision ?? videoDetail.data?.revision
      );
  }, [draftKey, config, videoOpened, requestedVideoId, savedVideo?.revision]);
  const readiness = trpc.video.options.useQuery(scope, {
    enabled: !!organizationId && canCreate,
  });
  const utils = trpc.useUtils();
  const approveLogo = trpc.assetLibrary.approveAndAdd.useMutation(),
    reviewLogo = trpc.assetLibrary.review.useMutation(),
    submitLogo = trpc.assetLibrary.submit.useMutation();
  const imageSave = trpc.creativeBuilder.save.useMutation(),
    videoSave = trpc.video.save.useMutation();
  const imageGenerate = trpc.creativeBuilder.generate.useMutation(),
    videoGenerate = trpc.video.generate.useMutation();
  const copyAI = trpc.creativeBuilder.refreshCopy.useMutation(),
    promptAI = trpc.video.draftPrompt.useMutation();
  const image = config.image,
    video = config.video,
    isImage = config.kind === "image";
  const setup = isImage ? image : video;
  const isSaved = savedSetups[config.kind] === JSON.stringify(setup);
  function rememberSaved(
    kind: ConfiguratorState["kind"],
    value: CreativeSetup | VideoSetup
  ) {
    setSavedSetups(previous => ({
      ...previous,
      [kind]: JSON.stringify(value),
    }));
  }
  const direction = isImage
    ? image
    : (video.direction ?? defaultVideoDirection);
  const selectedModel = models.data?.find(m => m.id === setup.modelId);
  const model = generationModel(selectedModel?.routeId ?? setup.modelId ?? "");
  const missingVideoSource =
    !isImage && !!model && requiresVideo(model) && !video.sourceVideoKey;
  const referenceCount = isImage
    ? imageReferenceCount(image)
    : videoReferenceCount(video);
  // Keep incompatible choices discoverable with reasons; filtering is an explicit choice.
  const automaticCapability = "all";
  const capability = capabilityOverrides[config.kind] ?? automaticCapability;
  const setCapability = (value: string) =>
    setCapabilityOverrides(previous => ({ ...previous, [config.kind]: value }));
  const resetCapability = () =>
    setCapabilityOverrides(previous => ({
      ...previous,
      [config.kind]: undefined,
    }));
  const incompatible = model
    ? modelCompatibility(
        model,
        referenceCount,
        !isImage && !!video.sourceVideoKey
      )
    : null;
  const theme = getCreativeTheme(direction.theme);
  const scene = isImage
    ? image.shot === "product"
      ? "product"
      : image.shot === "lifestyle"
        ? "lifestyle"
        : "people"
    : (video.direction?.setting ?? "product");
  const currentSection = configuratorSections.find(s => s.id === section)!;
  const products = options.data?.products ?? [];
  const selectedProduct = products.find(
    p => p.id === image.products[0]?.productId
  );
  const selectedCatalog = trpc.video.catalogImages.useQuery(
    {
      ...scope,
      selectedOnly: true,
      selectedKeys: video.imageKeys.filter(k => k.startsWith("product_image:")),
    },
    { enabled: canCreate && !isImage }
  );
  const videoReference =
    assets.data?.find(a => a.key === video.imageKeys[0]) ??
    selectedCatalog.data?.items.find(a => a.key === video.imageKeys[0]);
  const factProducts = isImage
    ? image.products.flatMap(selection => {
        const product = products.find(p => p.id === selection.productId);
        return product
          ? [
              {
                ...product,
                imageUrl: product.images.find(i => i.id === selection.imageId)
                  ?.url,
              },
            ]
          : [];
      })
    : Array.from(
        new Map(
          (selectedCatalog.data?.items ?? []).flatMap(item =>
            video.imageKeys.includes(item.key) && item.product
              ? [
                  [
                    item.product.id,
                    { ...item.product, imageUrl: item.url },
                  ] as const,
                ]
              : []
          )
        ).values()
      );
  const factSelections = isImage
    ? image.products
    : (video.productSelections ?? []);
  const preview = isImage
    ? (selectedProduct?.images.find(i => i.id === image.products[0]?.imageId)
        ?.url ??
      assets.data?.find(a => a.key === image.sourceAssetKeys?.[0])?.url ??
      options.data?.references.find(a => a.id === image.referenceAssetIds?.[0])
        ?.url)
    : videoReference?.url;
  const issues: string[] = [];
  if (isImage) {
    issues.push(...generationSetupIssues(image));
    if (options.data?.brand?.status !== "active")
      issues.push("Activate your Brand Kit before generating images.");
    if (
      image.products.some(
        p =>
          !products.some(
            item =>
              item.id === p.productId &&
              (p.imageId === null
                ? item.recordType === "service"
                : item.images.some(i => i.id === p.imageId))
          )
      )
    )
      issues.push(
        "A selected catalog image is no longer available. Choose it again."
      );
    if (
      image.promotionMode === "platform" &&
      !image.promotion?.description.trim() &&
      !options.data?.brand?.businessProfile?.summary?.trim()
    )
      issues.push(
        "Describe your business, service or subscription in Subject & sources."
      );
    const parsed = creativeSetupSchema.safeParse(image);
    if (!parsed.success) issues.push(parsed.error.issues[0].message);
  } else {
    if (!videoOpened)
      issues.push(videoDetail.error?.message ?? "Opening your saved video…");
    if (pendingVideoJob && videoDetail.data?.id !== pendingVideoJob)
      issues.push(videoDetail.error?.message ?? "Checking your video request…");
    if (
      videoDetail.data?.id === pendingVideoJob &&
      (activeVideoStatuses.includes(videoDetail.data.status) ||
        videoDetail.data.status === "attention")
    )
      issues.push(
        "Your current video request is still being processed. Follow its progress in the preview."
      );
    if (missingVideoSource)
      issues.push(
        "This model needs an existing source video. Add a clip in Subject & sources, or choose Create from images."
      );
    const problem = videoSetupProblem(video);
    if (problem) issues.push(problem);
    if (!video.prompt.trim())
      issues.push("Describe what should happen in your video.");
    if (!readiness.data?.ready)
      issues.push("Video generation is awaiting service readiness.");
    const parsed = videoSetupSchema.safeParse(video);
    if (!parsed.success) issues.push(parsed.error.issues[0].message);
  }
  if (models.isError)
    issues.push("Could not check model availability. Retry the model catalog.");
  if (!selectedModel?.available)
    issues.push(
      selectedModel?.reason ?? "Choose an available generation model."
    );
  if (incompatible) issues.push(incompatible);
  const [quotedConfig, setQuotedConfig] = useState(config);
  useEffect(() => {
    const timer = setTimeout(() => setQuotedConfig(config), 500);
    return () => clearTimeout(timer);
  }, [config]);
  const sameQuote = JSON.stringify(quotedConfig) === JSON.stringify(config);
  const imageQuote = trpc.creativeBuilder.quote.useQuery(
    { ...scope, setup: quotedConfig.image },
    {
      enabled: canCreate && isImage && sameQuote && !issues.length,
      retry: false,
      refetchOnWindowFocus: false,
    }
  );
  const videoQuote = trpc.video.quote.useQuery(
    { ...scope, setup: quotedConfig.video },
    {
      enabled: canCreate && !isImage && sameQuote && !issues.length,
      retry: false,
      refetchOnWindowFocus: false,
    }
  );
  const quote = isImage ? imageQuote : videoQuote;
  const imageOutputs = creativeImageOutputs(quotedConfig.image);
  const planningOutputs = imageOutputs.length
    ? imageOutputs
    : quotedConfig.image.formatIds
        .map(formatDetails)
        .filter(Boolean)
        .map(f => ({ width: f!.width, height: f!.height }));
  const planning = trpc.models.studioEstimate.useQuery(
    {
      ...scope,
      kind: config.kind,
      modelId:
        (isImage ? quotedConfig.image.modelId : quotedConfig.video.modelId) ??
        "",
      options:
        (isImage
          ? quotedConfig.image.modelOptions
          : quotedConfig.video.modelOptions) ?? {},
      outputs:
        isImage && planningOutputs.length
          ? planningOutputs
          : [{ width: 1080, height: 1080 }],
      sourceSeconds: !isImage
        ? assets.data?.find(a => a.key === video.sourceVideoKey)
            ?.durationSeconds
        : undefined,
    },
    {
      enabled: canCreate && !!selectedModel?.available && sameQuote,
      retry: false,
      refetchOnWindowFocus: false,
    }
  );

  const baselineImageQuote = trpc.creativeBuilder.quote.useQuery(
    { ...scope, setup: baseline?.config.image ?? image },
    {
      enabled:
        canCreate &&
        compareOpen === "builds" &&
        baseline?.config.kind === "image",
      retry: false,
      refetchOnWindowFocus: false,
    }
  );
  const baselineVideoQuote = trpc.video.quote.useQuery(
    { ...scope, setup: baseline?.config.video ?? video },
    {
      enabled:
        canCreate &&
        compareOpen === "builds" &&
        baseline?.config.kind === "video",
      retry: false,
      refetchOnWindowFocus: false,
    }
  );
  const baselineQuote =
    baseline?.config.kind === "image" ? baselineImageQuote : baselineVideoQuote;
  const credits =
    !issues.length && sameQuote && !quote.isFetching && !quote.error
      ? quote.data?.credits
      : undefined;
  const ready = credits !== undefined && !busy && !(isImage && pendingImageJob);
  const videoQuoteFailed = !isImage && sameQuote && !!quote.error;
  const estimateCredits =
    videoQuoteFailed || missingVideoSource
      ? undefined
      : (credits ?? planning.data?.credits ?? selectedModel?.estimatedCredits);
  const quoteLabel = videoQuoteFailed
    ? "Credit estimate unavailable"
    : missingVideoSource
      ? "Source video required for pricing"
      : estimateCredits != null
        ? `${credits === undefined ? "≈ " : ""}${estimateCredits.toLocaleString()} credits`
        : planning.error
          ? "Credits unavailable"
          : "Calculating credits…";
  const creditDetail = videoQuoteFailed
    ? "This setup cannot currently be priced. Refresh credits or choose another model; no generation has started."
    : missingVideoSource
      ? "Add an existing clip or choose Create from images."
      : credits !== undefined
        ? !isImage && videoQuote.data?.estimatedFromRates
          ? "Estimated from model rates. Your accepted credit charge is fixed."
          : "Total for this creative"
        : !sameQuote || planning.isFetching
          ? "Updating with your choices…"
          : (planning.data?.assumptions ??
            "Select a model to see its credit estimate");
  const comparisonModels = (models.data ?? []).filter(
    m =>
      m.kind === config.kind &&
      m.enabled !== false &&
      compareIds.includes(m.id) &&
      generationModel(m.routeId)
  );
  function keepComparison(value: ConfigurationSnapshot) {
    setBaseline(value);
  }
  function duplicateForComparison() {
    keepComparison({
      config: structuredClone(config),
      credits: credits ?? null,
      capturedAt: Date.now(),
    });
    if (isImage) {
      setSavedImage(null);
      updateImage({ name: image.name.slice(0, 145) + " · Alternative" });
    } else {
      setSavedVideo(null);
      setPendingVideoJob(null);
      update(
        {
          ...configRef.current,
          video: {
            ...video,
            title: video.title.slice(0, 145) + " · Alternative",
          },
        },
        true
      );
    }
    toast.success(
      "Original kept for comparison. Customize this alternative, then choose Compare builds."
    );
  }
  function swapBuilds() {
    if (!baseline) return;
    const restored = baseline.config;
    keepComparison({
      config: structuredClone(config),
      credits: credits ?? null,
      capturedAt: Date.now(),
    });
    setSavedImage(null);
    setSavedVideo(null);
    setSavedSetups({});
    setPendingVideoJob(null);
    journey.reset();
    update(structuredClone(restored), true);
    go("output", "review");
  }
  function toggleCompare(id: string) {
    const currentIds = comparisonModels.map(m => m.id);
    if (currentIds.includes(id))
      setCompareIds(currentIds.filter(i => i !== id));
    else if (currentIds.length < 3) setCompareIds([...currentIds, id]);
    else toast.info("Compare up to three models. Remove one to add another.");
  }
  const initialized = useRef(false);
  useEffect(() => {
    if (!options.data || initialized.current) return;
    initialized.current = true;
    if (
      configRef.current.image.name === "Untitled creative" &&
      !configRef.current.image.products.length &&
      !configRef.current.image.promotionMode &&
      !["products", "mixed"].includes(
        options.data.brand?.businessProfile?.model ?? "products"
      )
    )
      updateImage({
        promotionMode: "platform",
        products: [],
        promotion: { kind: "platform", title: "", description: "" },
      });
  }, [options.data]);
  function update(next: ConfiguratorState, detachVideo = false) {
    setConfig(next);
    setError("");
    if (
      requestedVideoId &&
      (detachVideo || next.kind !== configRef.current.kind)
    ) {
      writeStudioDraft(
        studioDraftKey(user?.id, organizationId, "creative"),
        next
      );
      // Detach the saved-video link without leaving this in-memory session.
      setPendingVideoJob(null);
      navigate("/app/creatives/studio", { replace: true });
    }
  }
  function updateImage(patch: Partial<CreativeSetup>) {
    update({
      ...configRef.current,
      image: { ...configRef.current.image, ...patch },
    });
  }
  function updateVideo(patch: Partial<VideoSetup>) {
    update({
      ...configRef.current,
      video: videoWithSources({ ...configRef.current.video, ...patch }),
    });
  }
  function updateDirection(patch: Partial<VideoDirection>) {
    if (isImage) updateImage(patch);
    else
      updateVideo({
        direction: { ...(video.direction ?? defaultVideoDirection), ...patch },
      });
  }
  function navigateCategory(sectionId: string, categoryId: string) {
    setSection(sectionId);
    setCategory(
      categoryId ??
        configuratorSections.find(s => s.id === sectionId)!.categories[0].id
    );
    setTab("all");
    setSearch("");
    setMaker("all");
    setMaxCredits("");
    scrollStudioChoices(studioRoot.current);
  }
  function go(sectionId: string, categoryId?: string) {
    journey.navigate(sectionId, categoryId);
  }
  function chooseModel(m: NonNullable<typeof models.data>[number]) {
    const def = generationModel(m.routeId)!;
    if (isImage)
      updateImage({ modelId: m.id, modelOptions: modelDefaults(def) });
    else updateVideo({ ...videoWithModel(video, def), modelId: m.id });
    toast.info(
      "Model selected. Its settings use current defaults; your source selections were preserved."
    );
  }
  function modelSettingsChanged(values: ModelOptions) {
    if (isImage) updateImage({ modelOptions: values });
    else if (model)
      updateVideo({
        ...videoWithModel(video, model, values),
        modelId: video.modelId,
      });
  }
  async function saveDraft() {
    if (!canCreate || busy || !videoOpened) return;
    setBusy(true);
    setError("");
    try {
      if (isImage) {
        const result = await imageSave.mutateAsync({
          ...scope,
          setup: image,
          briefId: savedImage?.briefId,
          expectedUpdatedAtMs: savedImage?.updatedAtMs,
        });
        setSavedImage(result);
        rememberSaved("image", image);
        await utils.creativeBuilder.options.invalidate();
      } else {
        const result = await videoSave.mutateAsync({
          ...scope,
          setup: video,
          ...savedVideo,
        });
        setSavedVideo({ id: result.id, revision: result.revision });
        rememberSaved("video", video);
        await utils.video.list.invalidate();
        if (requestedVideoId && requestedVideoId !== result.id)
          navigate("/app/creatives/studio?video=" + result.id, {
            replace: true,
          });
      }
      toast.success(
        "Draft saved to your workspace. Open Saved drafts to continue on another device."
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save draft.");
    } finally {
      setBusy(false);
    }
  }
  async function generate() {
    if (!ready || credits === undefined || !canCreate) return;
    setBusy(true);
    setError("");
    try {
      if (isImage) {
        const saved = await imageSave.mutateAsync({
          ...scope,
          setup: image,
          briefId: savedImage?.briefId,
          expectedUpdatedAtMs: savedImage?.updatedAtMs,
        });
        setSavedImage(saved);
        rememberSaved("image", image);
        const started = await imageGenerate.mutateAsync({
          ...scope,
          briefId: saved.briefId,
          expectedUpdatedAtMs: saved.updatedAtMs,
          requestId: crypto.randomUUID(),
          quotedCredits: credits,
        });
        setPendingImageJob(started.jobId);
        document
          .querySelector(".cfg-stage")
          ?.scrollIntoView?.({ behavior: "smooth", block: "start" });
      } else {
        const saved = await videoSave.mutateAsync({
          ...scope,
          setup: video,
          ...savedVideo,
        });
        setSavedVideo({ id: saved.id, revision: saved.revision });
        rememberSaved("video", video);
        const started = await videoGenerate.mutateAsync({
          ...scope,
          id: saved.id,
          revision: saved.revision,
          quotedCredits: credits,
        });
        setPendingVideoJob(started.id);
        setSavedVideo(null);
        navigate("/app/creatives/studio?video=" + started.id, {
          replace: true,
        });
        document
          .querySelector(".cfg-stage")
          ?.scrollIntoView?.({ behavior: "smooth", block: "start" });
      }
      toast.success(
        isImage
          ? "Creating your images. Results will appear here and remain saved as drafts."
          : "Creating your video. The result will appear here and remain saved as a draft."
      );
      await utils.models.credits.invalidate();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Generation could not start.");
    } finally {
      setBusy(false);
      setConfirm(false);
    }
  }
  async function generateText() {
    const before = configRef.current;
    try {
      if (isImage) {
        const copy = await copyAI.mutateAsync({ ...scope, setup: image });
        if (before === configRef.current) updateImage({ copy });
        else
          toast.info(
            "Your newer edits were kept. Generate again to use the latest selections."
          );
      } else {
        const result = await promptAI.mutateAsync({ ...scope, setup: video });
        if (before === configRef.current)
          updateVideo({ prompt: result.prompt });
        else
          toast.info(
            "Your newer edits were kept. Generate again to use the latest selections."
          );
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not generate text.");
    }
  }
  function tabs(items: { id: string; name: string }[]) {
    return (
      <StudioCategories
        compact
        label="Choice groups"
        items={items.map(item => ({ id: item.id, title: item.name }))}
        current={tab}
        onSelect={setTab}
      />
    );
  }
  function cards(
    choices: Choice[],
    selected: string[],
    onSelect: (id: string) => void,
    multi = false
  ) {
    const filtered = choices.filter(c =>
      (c.title + " " + c.description)
        .toLowerCase()
        .includes(search.toLowerCase())
    );
    return (
      <>
        <div className="cfg-choice-count">
          {filtered.length} {category === "model" ? "models" : "choices"}{" "}
          <span>
            {category === "model" ? (
              <>
                Select one · Compare up to 3
                {(maker !== "all" ||
                  capability !== automaticCapability ||
                  maxCredits ||
                  search) && (
                  <button
                    type="button"
                    className="cfg-model-reset"
                    onClick={() => {
                      setMaker("all");
                      resetCapability();
                      setMaxCredits("");
                      setSearch("");
                    }}
                  >
                    Reset model filters
                  </button>
                )}
              </>
            ) : (
              <>
                {multi ? "Select multiple" : "Select one"} · Illustrations are
                visual guides
              </>
            )}
          </span>
        </div>
        <div className="cfg-card-grid">
          {filtered.map(c => (
            <article
              key={c.id}
              className={
                "cfg-card" +
                (selected.includes(c.id) ? " is-selected" : "") +
                (c.reason ? " is-unavailable" : "")
              }
            >
              <button
                className="cfg-choice"
                disabled={!!c.reason}
                aria-describedby={
                  c.reason ? `choice-reason-${category}-${c.id}` : undefined
                }
                aria-pressed={selected.includes(c.id)}
                aria-label={"Select " + c.title}
                onClick={() => onSelect(c.id)}
              >
                <div
                  className={
                    "cfg-card-art" +
                    (category === "brand" ? " cfg-contain" : "")
                  }
                >
                  {c.image ? (
                    <img src={c.image} alt={c.title} loading="lazy" />
                  ) : (
                    <ChoiceArt
                      name={c.title}
                      type={c.art}
                      palette={c.palette}
                    />
                  )}
                  {c.badge && <span className="cfg-badge">{c.badge}</span>}
                  <span className="cfg-selected-mark">
                    {selected.includes(c.id) ? <Check size={15} /> : "+"}
                  </span>
                </div>
                <div className="cfg-card-copy">
                  <h3>{c.title}</h3>
                  <p>{c.description}</p>
                  {c.footer && <div className="cfg-card-foot">{c.footer}</div>}
                </div>
              </button>
              {c.reason && (
                <p
                  id={`choice-reason-${category}-${c.id}`}
                  className="cfg-disabled-reason"
                >
                  {c.reason}
                </p>
              )}
              {c.notice && <p className="cfg-disabled-reason">{c.notice}</p>}
              <div className="cfg-card-tools">
                <button
                  className="cfg-info"
                  onClick={() => setInfo(c)}
                  aria-label={"More about " + c.title}
                >
                  <CircleHelp size={15} /> Details
                </button>
                {category === "model" && (
                  <label className="cfg-compare-check">
                    <input
                      type="checkbox"
                      checked={comparisonModels.some(m => m.id === c.id)}
                      onChange={() => toggleCompare(c.id)}
                      aria-label={"Compare " + c.title}
                    />{" "}
                    Compare
                  </label>
                )}
              </div>
            </article>
          ))}
        </div>
        {!filtered.length && (
          <div className="cfg-empty">
            No choices match.{" "}
            <button
              onClick={() => {
                setSearch("");
                setTab("all");
                setMaker("all");
                resetCapability();
                setMaxCredits("");
              }}
            >
              Reset filters
            </button>
          </div>
        )}
      </>
    );
  }
  const scenes: Choice[] = [
    {
      id: "product",
      title: "Subject only",
      description:
        "A focused product, service concept or brand composition without people.",
      art: "image",
    },
    {
      id: "lifestyle",
      title: "Lifestyle · no people",
      description:
        "Place your subject in a believable setting, with no people or faces.",
      art: "scene",
      palette: ["#183329", "#608c74", "#efedc5"],
    },
    {
      id: "people",
      title: "Lifestyle · with people",
      description: "Add one to four people from your existing model library.",
      art: "people",
      palette: ["#35252b", "#bb797a", "#ffe2c0"],
    },
  ];
  function content() {
    if (category === "audio") {
      const controls = Object.entries(
        model?.inputSchema.properties ?? {}
      ).filter(([k, p]) => /audio|sound/.test(k) && p.type === "boolean");
      return (
        <div className="cfg-form">
          <h3>Give your video a sound</h3>
          <p>
            Audio controls follow your selected model. Changes are included in
            the credit total.
          </p>
          {controls.length ? (
            controls.map(([key, property]) => (
              <Field
                key={key}
                title={property.title || key.replaceAll("_", " ")}
                help={property.description}
              >
                <VisualSelect
                  density="segmented"
                  value={String(
                    (video.modelOptions?.[key] ?? property.default ?? false) ===
                      true
                  )}
                  onChange={e =>
                    modelSettingsChanged({
                      ...video.modelOptions,
                      [key]: e.target.value === "true",
                    })
                  }
                >
                  <option value="false">Off</option>
                  <option value="true">On</option>
                </VisualSelect>
              </Field>
            ))
          ) : (
            <div className="cfg-note">
              This model does not expose audio controls.{" "}
              <button onClick={() => go("model")}>Explore other models</button>
            </div>
          )}
          <div className="cfg-note">
            <strong>Voice, music & sound effects</strong>
            <p>
              Separate voice selection, music tracks and audio mixing are not
              available in this prototype. For models with generated audio,
              describe the desired sound in your prompt; exact delivery depends
              on the model.
            </p>
          </div>
        </div>
      );
    }
    if (category === "subtitles")
      return (
        <div className="cfg-empty">
          <h3>Subtitles & finishing</h3>
          <p>
            Subtitle transcription, timing and style selection are not available
            in this prototype yet. No subtitle service is added to your build or
            credit total.
          </p>
          <p>
            Generated on-screen text is not a substitute for timed subtitles.
          </p>
        </div>
      );
    if (category === "type")
      return cards(
        [
          {
            id: "image",
            title: "Image",
            description:
              "Create campaign imagery, product scenes and brand visuals in multiple sizes.",
            art: "image",
            badge: "Still imagery",
            detail:
              "Uses the existing Image Creator. Approved catalog images, Brand Kit references, themes, people and copy flow into the same generation pipeline.",
          },
          {
            id: "video",
            title: "Video",
            description:
              "Create a product film or creator video. Edit, extend or transfer motion with compatible models.",
            art: "video",
            badge: "Moving stories",
            palette: ["#18253b", "#537fc0", "#d0f07d"],
            detail:
              "Uses the existing video generation pipeline. Choose a model and its supported duration, resolution, audio and inputs. Source-video operations depend on the selected model.",
          },
        ],
        [config.kind],
        id => {
          update({ ...config, kind: id as "image" | "video" });
        }
      );
    if (category === "productDetails")
      return (
        <>
          <ProductCategoryContext
            allowUnmapped
            products={factProducts}
            handling={isImage ? image.categoryHandling : video.categoryHandling}
            onChange={value =>
              isImage
                ? updateImage({ categoryHandling: value })
                : updateVideo({ categoryHandling: value })
            }
          />
          <StudioProductFacts
            products={factProducts}
            selections={factSelections}
            loading={isImage ? options.isLoading : selectedCatalog.isLoading}
            error={(isImage ? options.error : selectedCatalog.error)?.message}
            onRetry={() => {
              void (isImage ? options.refetch() : selectedCatalog.refetch());
            }}
            onSources={() => go("type", "source")}
            onChange={selection => {
              if (isImage)
                updateImage({
                  products: image.products.map(p =>
                    p.productId === selection.productId
                      ? { ...p, ...selection }
                      : p
                  ),
                });
              else
                updateVideo({
                  productSelections: [
                    ...(video.productSelections ?? []).filter(
                      p => p.productId !== selection.productId
                    ),
                    selection,
                  ],
                });
            }}
          />
        </>
      );
    if (category === "source")
      return (
        <>
          <ProductCategoryContext
            allowUnmapped
            products={factProducts}
            handling={isImage ? image.categoryHandling : video.categoryHandling}
            onChange={value =>
              isImage
                ? updateImage({ categoryHandling: value })
                : updateVideo({ categoryHandling: value })
            }
          />
          {isImage && image.preserveProduct && (
            <div className="cfg-note" role="status">
              {quote.error
                ? quote.error.message
                : issues.length
                  ? issues.join(" ")
                  : !sameQuote || quote.isFetching
                    ? "Checking product cutouts…"
                    : credits !== undefined
                      ? "Product cutouts are ready. After generation, align them over the complete design and save a separate version."
                      : "Select a product cutout and complete your setup to check readiness."}
            </div>
          )}
          <StudioSources
            key={`${config.kind}:${resetToken}`}
            draftKey={draftKey ? `${draftKey}:url:${config.kind}` : null}
            organizationId={organizationId!}
            role={membership?.role ?? "creator"}
            kind={config.kind}
            image={image}
            video={video}
            products={products}
            assets={assets.data ?? []}
            search={search}
            updateImage={updateImage}
            updateVideo={updateVideo}
            onModels={() => go("model")}
            onProductDetails={() => go("type", "productDetails")}
            onUploaded={async () => {
              await Promise.all([
                utils.assetLibrary.studioList.invalidate(),
                utils.creativeBuilder.options.invalidate(),
                utils.video.catalogImages.invalidate(),
              ]);
            }}
          />
        </>
      );
    if (category === "brand")
      return (
        <>
          <div className="cfg-note">
            <strong>{options.data?.brand?.name ?? "Your Brand Kit"}</strong>
            <p>
              {options.data?.brand?.status === "active"
                ? "Active · your saved brand context is available."
                : "Activate your Brand Kit before image generation."}
            </p>
            <Link href="/app/brand">
              Manage Brand Kit <ArrowRight size={13} />
            </Link>
          </div>
          <StudioLogos
            assets={assets.data ?? []}
            role={membership?.role ?? "creator"}
            selectedId={
              (isImage ? image.logoAssetId : video.logoAssetId) ?? null
            }
            search={search}
            loading={assets.isLoading}
            loadError={
              assets.error
                ? "Saved logos could not be loaded. Refresh to try again."
                : undefined
            }
            onChange={logoAssetId =>
              isImage
                ? updateImage({
                    logoAssetId,
                    ...(!logoAssetId ? { preserveLogo: false } : {}),
                  })
                : updateVideo({ logoAssetId })
            }
            onAction={async (asset, action) => {
              const input = {
                ...scope,
                key: asset.key,
                revision: asset.revision,
              };
              if (action === "submit") await submitLogo.mutateAsync(input);
              else if (asset.state === "needs_review")
                await reviewLogo.mutateAsync({
                  ...input,
                  decision: "approved",
                  note: "Approved from Creative Studio's logo picker.",
                });
              else await approveLogo.mutateAsync(input);
              await Promise.all([
                utils.assetLibrary.studioList.invalidate(),
                utils.assetLibrary.list.invalidate(),
                utils.creativeBuilder.options.invalidate(),
              ]);
              if (action === "submit")
                toast.success("Logo submitted for review.");
            }}
          />
          {!isImage && video.logoAssetId && (
            <p className="cfg-help">
              Your selected logo is included as a branding reference, with your
              scene and creative styling kept intact. AI rendering may vary from
              the original artwork.
            </p>
          )}
          {isImage && image.logoAssetId && (
            <div className="cfg-preserve-setting">
              <label>
                <input
                  type="checkbox"
                  checked={image.preserveLogo ?? false}
                  onChange={e =>
                    updateImage({ preserveLogo: e.target.checked })
                  }
                />
                Preserve original logo
              </label>
              <p className="cfg-help">
                Keep the uploaded artwork, colors and proportions. Use a
                transparent logo. Your creative keeps its full styling; the mark
                may move from your preferred corner to avoid covering text or
                the subject.
              </p>
              {image.preserveLogo && (
                <ChoiceField className="cfg-logo-position">
                  Logo position
                  <VisualSelect
                    density="compact"
                    aria-label="Logo position"
                    value={image.logoPosition ?? "top-left"}
                    onChange={e =>
                      updateImage({
                        logoPosition: e.target
                          .value as CreativeSetup["logoPosition"],
                      })
                    }
                  >
                    <option value="top-left">Top left</option>
                    <option value="top-right">Top right</option>
                    <option value="bottom-left">Bottom left</option>
                    <option value="bottom-right">Bottom right</option>
                  </VisualSelect>
                </ChoiceField>
              )}
            </div>
          )}
          {isImage && !!options.data?.references.length && (
            <section className="cfg-brand-references">
              <h3>Brand imagery</h3>
              <p className="cfg-help">
                Add up to three approved references for your brand's visual
                direction.
              </p>
              {cards(
                options.data.references.map(r => ({
                  id: `reference:${r.id}`,
                  title: r.name,
                  description: "Approved brand reference",
                  image: r.url,
                  reason:
                    (image.referenceAssetIds?.length ?? 0) >= 3 &&
                    !image.referenceAssetIds?.includes(r.id)
                      ? "Remove a reference before adding another."
                      : undefined,
                })),
                (image.referenceAssetIds ?? []).map(id => `reference:${id}`),
                key => {
                  const id = Number(key.split(":")[1]);
                  updateImage({
                    referenceAssetIds: image.referenceAssetIds?.includes(id)
                      ? image.referenceAssetIds.filter(x => x !== id)
                      : [...(image.referenceAssetIds ?? []), id],
                  });
                },
                true
              )}
            </section>
          )}
        </>
      );
    if (category === "scene")
      return cards(scenes, [scene], id => {
        if (isImage)
          updateImage({
            shot:
              id === "people" ? "multiple" : (id as "product" | "lifestyle"),
            people: id === "people" ? image.people : [],
            person: undefined,
          });
        else
          updateVideo({
            category: id === "people" ? "ugc" : "product",
            people: id === "people" ? video.people : [],
            direction: {
              ...(video.direction ?? defaultVideoDirection),
              setting: id as VideoDirection["setting"],
            },
          });
        if (scene === "people" && id !== "people")
          toast.info(
            "People were removed because the new scene has no people."
          );
      });
    if (category === "people")
      return scene !== "people" ? (
        <div className="cfg-empty">
          <ChoiceArt name="People" type="people" />
          <h3>Add a human element</h3>
          <p>
            Choose “Lifestyle · with people” in Scene to unlock the people
            library.
          </p>
          <button onClick={() => go("look", "scene")}>
            Choose a scene <ArrowRight size={14} />
          </button>
        </div>
      ) : (
        <StudioPeople
          organizationId={organizationId!}
          selected={isImage ? (image.people ?? []) : video.people}
          onChange={people =>
            isImage
              ? updateImage({ people, person: undefined })
              : updateVideo({ people })
          }
        />
      );
    if (category === "theme")
      return (
        <>
          <StudioChoicePicker
            title="Theme"
            choices={studioThemeChoices}
            groups={studioThemeGroups}
            selected={[direction.theme]}
            onSelect={id =>
              updateDirection({
                theme: id,
                themePrompt:
                  promptDefaults.data?.find(
                    p => p.id === `creative.theme.${id}`
                  )?.value ?? getCreativeTheme(id).direction,
              })
            }
          />
          <p className="cfg-help">
            Changing the theme updates visual direction and preserves your
            written copy.
          </p>
        </>
      );
    if (category === "style")
      return (
        <>
          <StudioChoicePicker
            title="Art style"
            choices={studioStyleChoices}
            selected={[direction.artStyle]}
            onSelect={id =>
              updateDirection({ artStyle: id as VideoDirection["artStyle"] })
            }
          />
          <ArtStyleInfluenceControl
            value={direction.artStyleInfluence}
            onChange={artStyleInfluence =>
              updateDirection({ artStyleInfluence })
            }
            preserveSourceStyle={isImage && !!image.enhancement}
          />
        </>
      );
    if (category === "mood")
      return cards(
        CREATIVE_MOODS.map((m, i) => ({
          id: m.id,
          title: m.name,
          description: m.direction,
          palette: [
            i % 2 ? "#112132" : "#2d2035",
            ["#8c82df", "#f08b65", "#536278", "#afbaa9"][i % 4],
            "#e7e7d5",
          ],
        })),
        [direction.mood],
        id => updateDirection({ mood: id as VideoDirection["mood"] })
      );
    if (category === "composition")
      return cards(
        [
          {
            id: "auto",
            title: "Art-directed",
            description:
              "Let the generator balance your subject and supporting content.",
          },
          {
            id: "left",
            title: "Subject left",
            description:
              "Request space to the right for copy or breathing room.",
          },
          {
            id: "center",
            title: "Subject center",
            description: "Keep the subject as the central focal point.",
          },
          {
            id: "right",
            title: "Subject right",
            description:
              "Request space to the left for copy or breathing room.",
          },
        ],
        [direction.placement],
        id => updateDirection({ placement: id as VideoDirection["placement"] })
      );
    if (category === "fonts" && isImage)
      return (
        <StudioFonts
          font={image.fontFamily}
          preserve={image.preserveFont ?? false}
          brandFonts={options.data?.brand?.fonts ?? []}
          search={search}
          onChange={updateImage}
        />
      );
    if (category === "message")
      return (
        <div className="cfg-form">
          <GenerationBrandContext organizationId={organizationId} />
          <ProductCategoryContext
            allowUnmapped
            products={factProducts}
            handling={isImage ? image.categoryHandling : video.categoryHandling}
            onChange={value =>
              isImage
                ? updateImage({ categoryHandling: value })
                : updateVideo({ categoryHandling: value })
            }
          />
          {!isImage && (
            <TaskPromptField
              promptId="video.planner"
              label="Video prompt writer instructions"
              value={video.plannerInstructions}
              onChange={value => updateVideo({ plannerInstructions: value })}
            />
          )}
          <div className="cfg-note">
            {isImage
              ? "This image pipeline requires a headline and CTA. Text is generated into the image; inspect spelling and placement in the result."
              : "Describe the action, sequence and camera movement. Dialogue and sound are available only on models that support them."}
          </div>
          <TaskPromptField
            promptId={isImage ? "creative.copy" : "video.direction"}
            label={
              isImage
                ? "Copy generation instructions"
                : "Video generation instructions"
            }
            value={
              isImage
                ? image.copyDefaultInstructions
                : video.defaultInstructions
            }
            onChange={value =>
              isImage
                ? updateImage({ copyDefaultInstructions: value })
                : updateVideo({ defaultInstructions: value })
            }
          />
          {isImage ? (
            (["headline", "subheadline", "cta"] as const).map(key => (
              <Field
                key={key}
                title={
                  key === "cta"
                    ? "Call to action · required"
                    : key === "headline"
                      ? "Headline · required"
                      : "Subheadline · optional"
                }
              >
                <input
                  value={image.copy[key]}
                  maxLength={
                    key === "cta" ? 60 : key === "headline" ? 180 : 400
                  }
                  onChange={e =>
                    updateImage({
                      copy: { ...image.copy, [key]: e.target.value },
                    })
                  }
                />
              </Field>
            ))
          ) : (
            <Field title="Video prompt · required">
              <textarea
                rows={7}
                value={video.prompt}
                maxLength={10000}
                placeholder="Describe the subject, action, scene and camera movement…"
                onChange={e => updateVideo({ prompt: e.target.value })}
              />
            </Field>
          )}
          <button
            className="cfg-secondary"
            disabled={
              copyAI.isPending ||
              promptAI.isPending ||
              (isImage && options.data?.brand?.status !== "active")
            }
            onClick={generateText}
          >
            <WandSparkles size={16} />
            {copyAI.isPending || promptAI.isPending
              ? "Writing…"
              : isImage
                ? "Generate copy from this setup"
                : "Generate prompt from this setup"}
            <ActionCredits
              organizationId={organizationId}
              operation={
                isImage ? "creativeBuilder.refreshCopy" : "video.draftPrompt"
              }
            />
          </button>
          {isImage && (
            <p className="cfg-help">
              Copy follows {theme.name} and your saved Brand voice. Event themes
              appear in the wording; offers come from your approved facts.
            </p>
          )}
          {isImage &&
            image.promotionMode === "platform" &&
            image.promotion?.sourceUrl && (
              <div className="cfg-copy-source">
                <span>
                  Copy source:{" "}
                  <strong>{image.promotion.title || "Selected page"}</strong>
                </span>
                <button type="button" onClick={() => go("type", "source")}>
                  Review page details{" "}
                  <ArrowRight size={14} aria-hidden="true" />
                </button>
              </div>
            )}
          {!isImage && !referenceCount && (
            <p className="cfg-help">
              Reference images are optional. AI can build a prompt from your
              written idea, selected page and brand details.
            </p>
          )}
        </div>
      );
    if (category === "direction")
      return (
        <div className="cfg-form">
          {isImage && (
            <TaskPromptField
              promptId="creative.image"
              label="Image generation instructions"
              value={image.imageDefaultInstructions}
              onChange={value =>
                updateImage({ imageDefaultInstructions: value })
              }
            />
          )}
          {isImage && (
            <GenerationBrandContext organizationId={organizationId} />
          )}
          <Field title="Theme direction">
            <textarea
              value={
                direction.themePrompt ||
                promptDefaults.data?.find(
                  p => p.id === `creative.theme.${direction.theme}`
                )?.value ||
                theme.direction
              }
              maxLength={4000}
              onChange={e => updateDirection({ themePrompt: e.target.value })}
            />
            <PromptDefaultControls
              promptId={`creative.theme.${direction.theme}`}
              value={
                direction.themePrompt ||
                promptDefaults.data?.find(
                  p => p.id === `creative.theme.${direction.theme}`
                )?.value ||
                theme.direction
              }
              onChange={themePrompt => updateDirection({ themePrompt })}
            />
          </Field>
          <Field
            title="Additional instructions for this creative"
            help="Optional changes for this creative only, such as composition, lighting or styling. Your Brand Kit and theme are already applied."
          >
            <textarea
              value={direction.extraDirection}
              maxLength={4000}
              onChange={e =>
                updateDirection({ extraDirection: e.target.value })
              }
            />
          </Field>
          {isImage && (
            <details>
              <summary>Default creative instructions</summary>
              <Field
                title="Reusable creative instructions"
                help="Added to your Brand Kit voice and selected subject. Brand updates do not overwrite these instructions."
              >
                <textarea
                  rows={7}
                  value={image.basePrompt}
                  maxLength={8000}
                  onChange={e => updateImage({ basePrompt: e.target.value })}
                />
                <PromptDefaultControls
                  promptId="creative.base"
                  value={image.basePrompt}
                  onChange={basePrompt => updateImage({ basePrompt })}
                />
              </Field>
            </details>
          )}
        </div>
      );
    if (category === "model") {
      const list = (models.data ?? []).filter(
        m => m.kind === config.kind && m.enabled
      );
      const makers = Array.from(new Set(list.map(m => m.maker))).sort();
      const inputChoices = [
        { id: "all", name: "All inputs" },
        {
          id: "prompt",
          name: isImage ? "Text prompt" : "Create from a prompt",
        },
        {
          id: "references",
          name: isImage ? "Reference images" : "Create from images",
        },
        ...(!isImage ? [{ id: "video", name: "Edit or extend a video" }] : []),
      ];
      const visible = list.filter(m => {
        const d = generationModel(m.routeId);
        return (
          d &&
          (maker === "all" || m.maker === maker) &&
          (capability !== "references" ||
            (referenceCapacity(d) > 0 && (isImage || !requiresVideo(d)))) &&
          (capability !== "video" || requiresVideo(d)) &&
          (capability !== "prompt" ||
            !(d.inputSchema.required ?? []).some(k => /_url/.test(k))) &&
          (!maxCredits ||
            (m.estimatedCredits != null &&
              m.estimatedCredits <= Number(maxCredits)))
        );
      });
      return (
        <div className="cfg-model-browser">
          <StudioFilterTabs
            label="Model filters"
            defaultValue="maker"
            items={[
              {
                id: "maker",
                title: "Model maker",
                summary: maker === "all" ? "All makers" : maker,
                icon: Sparkles,
                content: (
                  <VisualSelect
                    aria-label="Model maker"
                    density="compact"
                    value={maker}
                    onChange={e => setMaker(e.target.value)}
                  >
                    <option value="all">All makers</option>
                    {makers.map(m => (
                      <option key={m}>{m}</option>
                    ))}
                  </VisualSelect>
                ),
              },
              {
                id: "input",
                title: "Input",
                summary:
                  inputChoices.find(c => c.id === capability)?.name ??
                  "All inputs",
                icon: Layers3,
                content: (
                  <VisualSelect
                    aria-label="Input capability"
                    density="compact"
                    value={capability}
                    onChange={e => setCapability(e.target.value)}
                  >
                    {inputChoices.map(c => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </VisualSelect>
                ),
              },
              {
                id: "credits",
                title: "Credits",
                summary: maxCredits ? `Up to ${maxCredits}` : "Any amount",
                icon: Coins,
                content: (
                  <div className="cfg-model-credit-filter">
                    <Field title="Maximum starting credits">
                      <input
                        type="number"
                        min="0"
                        value={maxCredits}
                        placeholder="Any amount"
                        onChange={e => setMaxCredits(e.target.value)}
                      />
                    </Field>
                    <p className="cfg-help">
                      Filter by the starting estimate per image or video. Your
                      selected settings determine the final total.
                    </p>
                  </div>
                ),
              },
            ]}
          />
          {comparisonModels.length > 0 && (
            <div className="cfg-compare-bar">
              <span>
                <strong>{comparisonModels.length} / 3</strong> models to compare{" "}
                <small>Check Compare on any model card.</small>
              </span>
              <div className="cfg-actions">
                <button
                  disabled={!comparisonModels.length}
                  onClick={() => setCompareIds([])}
                >
                  Clear
                </button>
                <button
                  disabled={comparisonModels.length < 2}
                  onClick={() => setCompareOpen("models")}
                >
                  Compare models
                </button>
              </div>
            </div>
          )}
          {models.isLoading && <p>Loading model catalog…</p>}
          {models.error && (
            <button onClick={() => models.refetch()}>
              Retry model catalog
            </button>
          )}
          {cards(
            visible.map(m => {
              const d = generationModel(m.routeId)!;
              const reason = !m.available
                ? (m.reason ?? "Currently unavailable.")
                : undefined;
              const notice = m.available
                ? modelCompatibility(
                    d,
                    referenceCount,
                    !isImage && !!video.sourceVideoKey,
                    true
                  )
                : null;
              return {
                id: m.id,
                title: m.name,
                description:
                  (!isImage
                    ? requiresVideo(d)
                      ? "Existing video required · "
                      : "Create a new video · "
                    : "") +
                  m.maker +
                  " · " +
                  m.variant,
                image: studioModelArtwork(m.routeId, config.kind),
                art: config.kind,
                reason: reason ?? notice ?? undefined,
                footer: (
                  <>
                    {videoQuoteFailed && m.id === setup.modelId
                      ? "Credit estimate unavailable for this setup"
                      : m.estimatedCredits != null
                        ? "≈ " +
                          m.estimatedCredits +
                          " credits / " +
                          (isImage ? "image" : String(m.estimatedSeconds) + "s")
                        : "See credits on selection"}
                    <br />
                    {modelInputGuidance(d)}
                  </>
                ),
                detail: (
                  <ModelSynopsis model={d} name={m.name} maker={m.maker} />
                ),
              };
            }),
            [setup.modelId ?? ""],
            id => chooseModel(list.find(m => m.id === id)!)
          )}
          <p className="cfg-help">
            Starting estimates use model defaults. Your final total is shown
            before generation. Card artwork is visual inspiration.
          </p>
        </div>
      );
    }
    if (category === "settings" || (!isImage && category === "format"))
      return (
        <div className="cfg-form">
          <h3>{selectedModel?.name ?? "Select an AI model"}</h3>
          <p>
            Only settings supported by the selected model appear. Changing the
            model restores its own defaults.
          </p>
          <ModelSettings
            presentation="tiles"
            organizationId={organizationId}
            modelId={setup.modelId}
            options={setup.modelOptions}
            onChange={modelSettingsChanged}
          />
          {!isImage && (
            <p className="cfg-help">
              Video resolution is the model's output resolution. Aspect ratio
              determines framing; exact pixel dimensions are confirmed by the
              generated file. Some edit models inherit their source clip's
              framing and duration.
            </p>
          )}
        </div>
      );
    if (category === "format") {
      const formats = CREATIVE_FORMATS.filter(
        f => tab === "all" || f.channel === tab
      );
      const formatCards = (items: typeof formats) =>
        cards(
          items.map(f => ({
            id: f.id,
            title: f.name,
            description:
              (CREATIVE_CHANNELS.find(c => c.id === f.channel)?.name ?? "") +
              " · " +
              f.width +
              " × " +
              f.height +
              " px" +
              ("usage" in f
                ? " · " + f.usage
                : f.channel === "google_display"
                  ? " · Fixed Display banner"
                  : ""),
            footer: "Ratio " + ratioLabel(f.width, f.height),
            art: "format:" + f.width / f.height,
          })),
          image.formatIds,
          id => {
            const ids = image.formatIds.includes(id)
              ? image.formatIds.filter(i => i !== id)
              : [...image.formatIds, id];
            updateImage({
              formatIds: ids,
              channels: Array.from(
                new Set(
                  CREATIVE_FORMATS.filter(f => ids.includes(f.id)).map(
                    f => f.channel
                  )
                )
              ),
            });
          },
          true
        );
      return (
        <>
          {tabs([{ id: "all", name: "All channels" }, ...CREATIVE_CHANNELS])}
          <p className="cfg-help">
            Choose one or more output sizes. These are creative formats;
            selecting one does not connect an ad account or publish anything.
          </p>
          {tab === "google_display" ? (
            <>
              <h3>Responsive image assets</h3>
              <p className="cfg-help">
                For responsive Display ads, select both Landscape and Square.
                Portrait is for Performance Max and Demand Gen.
              </p>
              {formatCards(formats.filter(f => "group" in f))}
              <h3>Fixed Display banners</h3>
              <p className="cfg-help">
                For uploaded banner ads. These do not replace the required
                responsive image assets.
              </p>
              {formatCards(formats.filter(f => !("group" in f)))}
            </>
          ) : (
            formatCards(formats)
          )}
        </>
      );
    }
    return (
      <div className="cfg-review">
        <div className="cfg-note">
          <strong>
            {issues.length
              ? "A few choices need attention"
              : "Your configuration is ready"}
          </strong>
          <p>
            Review your selections and the current credit total. Generation
            creates an asset for review.
          </p>
        </div>
        <dl>
          {isImage && image.preserveProduct && (
            <div>
              <dt>Product preservation</dt>
              <dd>Complete AI design + editable original-product layer</dd>
            </div>
          )}
          {summary.map(s => (
            <div key={s.title}>
              <dt>{s.title}</dt>
              <dd>
                <button onClick={() => go(s.section, s.category)}>
                  {s.value}
                  <ChevronRight size={14} />
                </button>
              </dd>
            </div>
          ))}
        </dl>
        {issues.length > 0 && (
          <ul className="cfg-problems">
            {Array.from(new Set(issues)).map(i => (
              <li key={i}>{i}</li>
            ))}
          </ul>
        )}
        {quote.error && (
          <div className="cfg-problems">
            {quote.error.message}
            <button onClick={() => quote.refetch()}>Refresh credits</button>
          </div>
        )}
        <p className="cfg-help">
          The composition shown above is a creative direction preview, not an
          AI-generated result. Generation can vary; review the finished asset
          before use.
        </p>
      </div>
    );
  }
  const summary = [
    {
      title: "Creative",
      value: isImage ? "Image" : "Video",
      section: "type",
      category: "type",
    },
    {
      title: "Subject",
      value: isImage
        ? image.promotionMode === "platform"
          ? image.promotion?.title || "Business promotion"
          : image.products.length
            ? image.products.length + " catalog item(s)"
            : image.sourceAssetKeys?.length
              ? `${image.sourceAssetKeys.length} source images`
              : "Choose a subject"
        : video.imageKeys.length +
          " references" +
          (video.logoAssetId ? " + logo" : "") +
          (video.sourceVideoKey ? " + source clip" : ""),
      section: "type",
      category: "source",
    },
    {
      title: "Visual",
      value:
        theme.name +
        " · " +
        CREATIVE_ART_STYLES.find(s => s.id === direction.artStyle)?.name,
      section: "look",
      category: "theme",
    },
    {
      title: "People",
      value:
        scene === "people"
          ? ((isImage ? image.people?.length : video.people.length) ?? 0) +
            " selected"
          : "No people",
      section: "look",
      category: "scene",
    },
    {
      title: "AI Model",
      value: selectedModel?.name ?? model?.name ?? "Choose a model",
      section: "model",
      category: "model",
    },
    {
      title: "Output",
      value: isImage
        ? outputCount(image) +
          " image(s) · " +
          image.formatIds.length +
          " sizes"
        : String(video.modelOptions?.duration ?? video.duration) +
          "s · " +
          String(video.modelOptions?.resolution ?? video.resolution),
      section: "output",
      category: "format",
    },
  ];
  const categoryValues: Record<string, string> = {
    type: isImage ? "Image" : "Video",
    source: isImage
      ? image.promotionMode === "platform"
        ? image.promotion?.title || "Page promotion"
        : `${image.products.length + (image.sourceAssetKeys?.length ?? 0)} selected sources`
      : `${video.imageKeys.length} reference images`,
    brand: options.data?.brand?.name || "No Brand Kit",
    productDetails: factProducts.length
      ? `${factSelections.reduce((total, p) => total + p.featuredSpecKeys.length + (p.featuredFeatures?.length ?? 0) + Number(p.includePrice) + Number(!!p.includeDescription) + Number(!!p.includeAvailability), 0)} facts selected · ${factProducts.length} products`
      : "Choose catalog products",
    scene:
      scene === "people"
        ? "Lifestyle with people"
        : scene === "product"
          ? "Product spotlight"
          : "Lifestyle",
    people: `${selectedPeople(setup).length} selected`,
    theme: theme.name,
    style:
      CREATIVE_ART_STYLES.find(item => item.id === direction.artStyle)?.name ||
      direction.artStyle,
    mood:
      CREATIVE_MOODS.find(item => item.id === direction.mood)?.name ||
      direction.mood,
    composition:
      direction.placement === "auto"
        ? "Automatic"
        : `${direction.placement} placement`,
    fonts: `${image.fontFamily || "Automatic"}${image.preserveFont ? " · Preserve on" : ""}`,
    message: isImage
      ? image.copy.headline || "No headline yet"
      : video.prompt || "No prompt yet",
    direction: direction.extraDirection || "Creative defaults",
    audio: video.sound ? "Audio on" : "Audio off",
    subtitles: "Coming soon",
    model: selectedModel?.name || model?.name || "Choose a model",
    settings: Object.keys(
      (isImage ? image.modelOptions : video.modelOptions) ?? {}
    ).length
      ? "Custom model settings"
      : "Model defaults",
    format: isImage
      ? `${image.formatIds.length} sizes · ${outputCount(image)} images`
      : `${video.duration}s · ${video.resolution}`,
    review: issues.length
      ? `${issues.length} items to complete`
      : "Ready to review",
  };
  const journey = useStudioJourney({
    scopeKey: `${scopeKey}:${config.kind}`,
    sections: configuratorSections.map((item, i) => ({
      ...item,
      icon: sectionIcons[i],
      categories: item.categories
        .filter(c =>
          isImage ? !["audio", "subtitles"].includes(c.id) : c.id !== "fonts"
        )
        .map(c => ({
          ...c,
          value: categoryValues[c.id],
          disabled:
            (c.id === "people" && scene !== "people") || c.id === "subtitles",
          reason:
            c.id === "subtitles" ? "Coming soon" : "Choose a people scene",
          needsInput:
            (c.id === "model" && !model) ||
            (c.id === "brand" && !options.data?.brand) ||
            (c.id === "review" && issues.length > 0),
        })),
    })),
    section,
    category,
    onNavigate: navigateCategory,
    initialFocus: !!requestedVideoId,
  });
  useEffect(() => {
    const available = journey.active.categories.find(
      c => c.id === category && !c.disabled
    );
    if (!available) {
      const first = journey.active.categories.find(c => !c.disabled);
      if (first) setCategory(first.id);
    }
  }, [config.kind, scene, section, category]);
  if (!canCreate)
    return (
      <div className="surface p-8">
        A creator role is required to use Creative Studio.
      </div>
    );
  if (options.error)
    return (
      <div className="surface p-8">
        Could not load your workspace choices.{" "}
        <button onClick={() => options.refetch()}>Try again</button>
      </div>
    );
  return (
    <div className="cfg-root cfg-creative" ref={studioRoot}>
      <div className="cfg-heading">
        <div>
          <Link href="/app/creatives" className="cfg-back">
            <ArrowLeft size={14} /> All creative apps
          </Link>
          <div className="cfg-title">
            <h1>
              Creative Studio<span>Made by you</span>
            </h1>
          </div>
          <p>
            A little direction. A lot of possibility. Build your next image or
            video.
          </p>
        </div>
        <div className="cfg-actions">
          <div className="journey-kind" role="group" aria-label="Creative type">
            {(["image", "video"] as const).map(kind => (
              <button
                key={kind}
                type="button"
                aria-pressed={config.kind === kind}
                disabled={busy || !videoOpened}
                onClick={() => update({ ...config, kind })}
              >
                {kind === "image" ? (
                  <Image size={15} />
                ) : (
                  <Clapperboard size={15} />
                )}{" "}
                {kind === "image" ? "Image" : "Video"}
              </button>
            ))}
          </div>
          <button
            disabled={busy}
            onClick={duplicateForComparison}
            aria-label={
              baseline ? "Replace saved comparison" : "Duplicate & compare"
            }
          >
            <Copy size={15} />
            <span className="cfg-action-label-wide">
              {baseline ? "Replace comparison" : "Duplicate & compare"}
            </span>
            <span className="cfg-action-label-compact" aria-hidden="true">
              {baseline ? "Replace" : "Compare"}
            </span>
          </button>
          {baseline && (
            <button disabled={busy} onClick={() => setCompareOpen("builds")}>
              Compare builds
            </button>
          )}
          <button onClick={() => setDraftsOpen(true)} aria-label="Saved drafts">
            <FolderOpen size={15} />
            <span className="cfg-action-label-wide">Saved drafts</span>
            <span className="cfg-action-label-compact" aria-hidden="true">
              Drafts
            </span>
          </button>
          <button
            disabled={busy || !videoOpened}
            title="Reset only the current studio setup"
            onClick={() => {
              if (
                !window.confirm(
                  `Reset the current ${config.kind} setup on this device? Unsaved choices will be cleared. Saved drafts and workspace prompt defaults are unchanged.`
                )
              )
                return;
              const fresh = newConfiguration();
              fresh.image = newCreativeDefaults(
                fresh.image,
                promptDefaults.data ?? []
              );
              removeStudioDraft(
                draftKey ? `${draftKey}:url:${config.kind}` : null
              );
              removeStudioDraft(
                draftKey ? `${draftKey}:url:${config.kind}:tab` : null
              );
              update({ ...config, [config.kind]: fresh[config.kind] });
              setResetToken(value => value + 1);
              if (config.kind === "image") setSavedImage(null);
              else setSavedVideo(null);
            }}
          >
            Reset setup
          </button>
          <PromptDefaultsLink
            label="Prompt defaults"
            promptId={
              config.kind === "video" ? "video.direction" : "creative.base"
            }
          />
          <button disabled={busy || !videoOpened} onClick={saveDraft}>
            <Save size={15} /> Save draft
          </button>
        </div>
      </div>
      {learning && (
        <details
          className="rounded-xl border border-border bg-accent/50 p-4 text-sm dark:bg-accent/20"
          open
        >
          <summary className="font-medium">
            Test brief from historical evidence · {learning.sourceAdIds.length}{" "}
            source ads
          </summary>
          <p className="mt-2 whitespace-pre-wrap">{learning.hypothesis}</p>
          <p className="mt-2 text-muted-foreground">
            Review this hypothesis, select your product and creative direction,
            then save or generate. The brief and source references stay with
            this creative.
          </p>
        </details>
      )}
      {learningId && !learning && (
        <p role="alert">
          This learning brief is unavailable in this workspace or browser
          session. Return to the optimization result to open it again.
        </p>
      )}
      {!videoOpened && (
        <p role={videoDetail.error ? "alert" : "status"}>
          {videoDetail.error?.message ?? "Opening your saved video…"}
          {videoDetail.error && (
            <button
              type="button"
              onClick={() => {
                setPendingVideoJob(null);
                update(configRef.current, true);
              }}
            >
              Start a new draft
            </button>
          )}
        </p>
      )}
      <fieldset
        disabled={busy || (!videoOpened && !videoDetail.error)}
        className="cfg-workspace"
      >
        <StudioSummary
          subtitle={`${isImage ? image.name : video.title} · ${isImage ? "Image" : "Video"}`}
          thumbnail={preview}
          forceOpen={
            !!pendingImageJob ||
            !!pendingVideoJob ||
            !!savedImage ||
            !!savedVideo
          }
        >
          <StudioPreview
            key={config.kind + ":" + (savedImage?.briefId ?? "new")}
            summary={
              <>
                <div className="cfg-build-top">
                  <span className="cfg-eyebrow">YOUR CREATIVE, YOUR WAY</span>
                  <span
                    className={`cfg-draft-status${isSaved ? " is-saved" : ""}`}
                    role="status"
                  >
                    {isSaved
                      ? "Saved to workspace"
                      : "Unsaved choices · Save draft to keep"}
                  </span>
                </div>
                <Field title="Creative name">
                  <input
                    aria-label="Creative name"
                    value={isImage ? image.name : video.title}
                    maxLength={160}
                    onChange={e =>
                      isImage
                        ? updateImage({ name: e.target.value })
                        : updateVideo({ title: e.target.value })
                    }
                  />
                </Field>
                <div className="cfg-summary">
                  {summary
                    .filter(s =>
                      ["Subject", "Visual", "Output"].includes(s.title)
                    )
                    .map(s => (
                      <button
                        key={s.title}
                        onClick={() => go(s.section, s.category)}
                      >
                        <span>{s.title}</span>
                        <strong>{s.value}</strong>
                        <ChevronRight size={13} />
                      </button>
                    ))}
                </div>
              </>
            }
            organizationId={organizationId!}
            role={membership?.role ?? ""}
            jobId={isImage ? pendingImageJob : null}
            videoJobId={isImage ? null : pendingVideoJob}
            videoJob={videoDetail.data}
            videoLoadError={videoDetail.error?.message}
            referenceUrl={preview}
            onSettled={() => {
              if (isImage) {
                setPendingImageJob(null);
                void utils.brand.promptContext.invalidate();
              }
              void utils.assetLibrary.studioList.invalidate();
              void utils.models.credits.invalidate();
              void utils.video.list.invalidate();
            }}
            kind={config.kind}
            briefId={savedImage?.briefId}
            assets={assets.data ?? []}
            videos={videos.data ?? []}
            reuse={trial => {
              setSavedImage(null);
              setSavedVideo(null);
              setSavedSetups(previous => ({
                ...previous,
                [trial.imageSetup ? "image" : "video"]: undefined,
              }));
              setPendingVideoJob(null);
              journey.reset();
              update(
                {
                  ...configRef.current,
                  ...(trial.imageSetup
                    ? {
                        kind: "image",
                        image: {
                          ...trial.imageSetup,
                          name:
                            trial.imageSetup.name.slice(0, 140) +
                            " · new version",
                        },
                      }
                    : {}),
                  ...(trial.videoSetup
                    ? {
                        kind: "video",
                        video: {
                          ...trial.videoSetup,
                          title:
                            trial.videoSetup.title.slice(0, 140) +
                            " · new version",
                        },
                      }
                    : {}),
                },
                true
              );
              toast.success(
                "Settings loaded into a new draft. Review them before generating."
              );
            }}
          >
            <div
              className="cfg-preview"
              style={{ background: theme.palette[0] }}
            >
              {preview ? (
                <img src={preview} alt="Selected source reference" />
              ) : (
                <ChoiceArt
                  name={theme.name}
                  type={scene === "people" ? "people" : config.kind}
                  palette={theme.palette}
                />
              )}
              <span className="cfg-preview-label">
                {preview ? "Source reference" : "Visual inspiration"}
              </span>
              <div className="cfg-preview-caption">
                <span>
                  {isImage ? "STILL / " : "MOTION / "}
                  {theme.name}
                </span>
                <strong>
                  {isImage
                    ? image.copy.headline || "Your story starts here."
                    : video.title}
                </strong>
              </div>
            </div>
          </StudioPreview>
        </StudioSummary>
        <StudioJourney journey={journey}>
          <div className="cfg-body">
            <div className="cfg-content-title">
              <div>
                <span className="cfg-eyebrow">{currentSection.title}</span>
                <h2>
                  {
                    currentSection.categories.find(c => c.id === category)
                      ?.title
                  }
                </h2>
              </div>
              {["model", "source", "mood", "format", "fonts"].includes(
                category
              ) && (
                <label className="cfg-search">
                  <Search size={16} />
                  <input
                    aria-label="Search choices"
                    placeholder="Find your next choice…"
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                  />
                  {search && (
                    <button
                      onClick={() => setSearch("")}
                      aria-label="Clear search"
                    >
                      <X size={14} />
                    </button>
                  )}
                </label>
              )}
            </div>
            {options.isLoading ? (
              <p className="cfg-empty">
                <Loader2 className="animate-spin" /> Loading your workspace…
              </p>
            ) : (
              content()
            )}
          </div>
        </StudioJourney>
      </fieldset>
      {error && (
        <div role="alert" className="cfg-problems">
          {error}
        </div>
      )}
      {!pendingImageJob && (
        <>
          {missingVideoSource && (
            <div
              className="cfg-note"
              role="status"
              aria-label="Video input required"
            >
              <strong>
                {selectedModel?.name} · {selectedModel?.variant} needs an
                existing video clip.
              </strong>
              <p>
                Your photos and logo are retained, but they cannot be extended
                as a video. Add a clip in Subject & sources → Source video, or
                choose a model that creates a new video from images.
              </p>
              <button
                type="button"
                onClick={() => {
                  setCapability("references");
                  go("model");
                }}
              >
                Choose Create from images
              </button>
            </div>
          )}
          {!ready && (issues.length > 0 || quote.error) && (
            <div className="cfg-ready-help" role="status">
              <button type="button" onClick={() => go("output", "review")}>
                <CircleHelp size={15} aria-hidden="true" />
                <span>{issues[0] ?? quote.error?.message}</span>
                <ArrowRight size={15} aria-hidden="true" />
              </button>
            </div>
          )}
          <StudioRunBar
            quoteLabel={quoteLabel}
            detail={creditDetail}
            busy={busy}
            remaining={issues.length}
            disabled={!ready}
            label={`Generate ${isImage ? "images" : "video"}`}
            onRun={() => setConfirm(true)}
          />
        </>
      )}
      {info && (
        <Dialog open onOpenChange={open => !open && setInfo(null)}>
          <DialogContent className="cfg-modal sm:max-w-xl">
            <DialogTitle>{info.title}</DialogTitle>
            <DialogDescription>{info.description}</DialogDescription>
            {info.image ? (
              <img
                className="max-h-56 w-full object-contain"
                src={info.image}
                alt={info.title}
              />
            ) : (
              <ChoiceArt
                name={info.title}
                type={info.art}
                palette={info.palette}
              />
            )}
            <div className="cfg-synopsis">
              {info.detail ?? info.description}
            </div>
            {info.reason && <p className="cfg-problems">{info.reason}</p>}
          </DialogContent>
        </Dialog>
      )}
      {compareOpen === "models" && comparisonModels.length >= 2 && (
        <ModelComparison
          choices={comparisonModels}
          references={referenceCount}
          hasVideo={!isImage && !!video.sourceVideoKey}
          selectedId={setup.modelId}
          onChoose={id => chooseModel(models.data!.find(m => m.id === id)!)}
          onClose={() => setCompareOpen(null)}
        />
      )}
      {compareOpen === "builds" && baseline && (
        <ConfigurationComparison
          baseline={baseline}
          current={config}
          credits={credits}
          baselineQuote={{
            credits: baselineQuote.data?.credits,
            pending: baselineQuote.isFetching,
            error: baselineQuote.error?.message,
          }}
          context={{
            products,
            assets: [
              ...(assets.data ?? []),
              ...(selectedCatalog.data?.items ?? []),
            ],
            references: options.data?.references ?? [],
            logos: options.data?.logos ?? [],
            models: models.data ?? [],
          }}
          onSwap={swapBuilds}
          onClose={() => setCompareOpen(null)}
        />
      )}
      <Dialog open={confirm} onOpenChange={open => !busy && setConfirm(open)}>
        <DialogContent className="cfg-modal">
          <DialogTitle>
            Generate this {isImage ? "image set" : "video"}?
          </DialogTitle>
          <DialogDescription>
            Your current configuration will use {credits ?? "the displayed"}{" "}
            credits. The result goes to your workspace for review.
            {isImage &&
              image.preserveProduct &&
              " The complete creative is saved first. Use Adjust original product on the result to align the catalog cutout and save a separate version."}
          </DialogDescription>
          <p>
            {selectedModel?.name} ·{" "}
            {isImage ? outputCount(image) + " images" : "1 video"}
          </p>
          {credits === undefined && (
            <p>
              Configuration or pricing changed. Close this dialog and review the
              current credit total.
            </p>
          )}
          <button className="cfg-primary" disabled={!ready} onClick={generate}>
            {busy ? "Starting…" : "Confirm · " + credits + " credits"}
          </button>
        </DialogContent>
      </Dialog>
      <Dialog open={draftsOpen} onOpenChange={setDraftsOpen}>
        <DialogContent className="cfg-modal sm:max-w-2xl">
          <DialogTitle>Saved workspace drafts</DialogTitle>
          <DialogDescription>
            Load a saved image or video configuration. Your other creative type
            is preserved.
          </DialogDescription>
          <div className="cfg-draft-list">
            {(options.data?.drafts ?? []).map(d => (
              <button
                key={d.id}
                onClick={() => {
                  const parsed = creativeSetupSchema.safeParse(d.setup);
                  if (!parsed.success)
                    return toast.error(
                      "This draft cannot be opened in Creative Studio."
                    );
                  update({ ...config, kind: "image", image: parsed.data });
                  journey.reset();
                  setSavedImage({ briefId: d.id, updatedAtMs: d.updatedAtMs });
                  rememberSaved("image", parsed.data);
                  setDraftsOpen(false);
                  go("type");
                }}
              >
                <Image size={18} />
                <span>
                  {d.name}
                  <small>Image draft</small>
                </span>
                <ChevronRight size={16} />
              </button>
            ))}
            {(videos.data ?? [])
              .filter(d => d.status === "draft")
              .map(d => (
                <button
                  key={d.id}
                  onClick={() => {
                    const parsed = videoSetupSchema.safeParse(d.setup);
                    if (!parsed.success)
                      return toast.error(
                        "This draft cannot be opened in Creative Studio."
                      );
                    update({
                      ...config,
                      kind: "video",
                      video: videoWithSources(parsed.data),
                    });
                    journey.reset();
                    setSavedVideo({ id: d.id, revision: d.revision });
                    rememberSaved("video", videoWithSources(parsed.data));
                    setPendingVideoJob(null);
                    setDraftsOpen(false);
                    go("type");
                    if (requestedVideoId && requestedVideoId !== d.id)
                      navigate("/app/creatives/studio?video=" + d.id, {
                        replace: true,
                      });
                  }}
                >
                  <Clapperboard size={18} />
                  <span>
                    {d.setup.title}
                    <small>Video draft</small>
                  </span>
                  <ChevronRight size={16} />
                </button>
              ))}
            {!options.data?.drafts.length &&
              !videos.data?.some(d => d.status === "draft") && (
                <p>
                  No saved drafts yet. Configure your creative and choose Save
                  draft.
                </p>
              )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
function ratioLabel(w: number, h: number) {
  if (Math.abs(w / h - 1.91) < 0.01) return "1.91:1";
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
  const g = gcd(w, h);
  return w / g + ":" + h / g;
}
function ModelSynopsis({
  model,
  name,
  maker,
}: {
  model: ModelDefinition;
  name: string;
  maker: string;
}) {
  const properties = model.inputSchema.properties;
  return (
    <>
      <p>
        <strong>{name}</strong> by {maker}. {model.variant}. This overview
        describes the capabilities offered by the current integration.
      </p>
      <dl>
        <dt>Reference images</dt>
        <dd>Up to {referenceCapacity(model)}</dd>
        <dt>Required source material</dt>
        <dd>
          {requiresVideo(model)
            ? "Source video required"
            : (model.inputSchema.required ?? []).some(k =>
                  /image|frame/.test(k)
                )
              ? "Reference image required"
              : "Can start with a text prompt"}
        </dd>
        {["duration", "resolution", "quality", "aspect_ratio"].map(
          k =>
            properties[k] && (
              <div key={k}>
                <dt>{k.replaceAll("_", " ")}</dt>
                <dd>
                  {properties[k].enum?.join(" · ") ??
                    properties[k].description ??
                    "Model-controlled"}
                </dd>
              </div>
            )
        )}
        <dt>Audio control</dt>
        <dd>
          {properties.generate_audio || properties.sound
            ? "Available in model settings"
            : "No audio toggle exposed"}
        </dd>
      </dl>
      <p>
        Use Model settings for the exact controls. The final credit total
        reflects your settings and output count.
      </p>
    </>
  );
}
