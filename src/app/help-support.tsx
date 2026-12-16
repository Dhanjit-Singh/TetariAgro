import { authedFetch } from "@/api/client";
import { AppFooter } from "@/components/AppFooter";
import { ScreenHeader } from "@/components/ScreenHeader";
import { useToast } from "@/context/ToastContext";
import { COLORS, RADIUS, SPACING } from "@/theme/theme";

import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Clock,
  CreditCard,
  Headphones,
  Mail,
  MessageCircle,
  Package,
  Phone,
  RefreshCw,
  Send,
  ShieldCheck,
  ShoppingBag,
  Truck,
  X,
} from "lucide-react-native";

import { useCallback, useEffect, useRef, useState } from "react";

import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { SafeAreaView } from "react-native-safe-area-context";

type FAQ = {
  question: string;
  answer: string;
};

type SupportCategory = "order" | "payment" | "delivery" | "product" | "other";

type SupportMessage = {
  _id?: string;
  message: string;
  senderRole: "customer" | "admin";
  createdAt?: string;
  sender?: { name?: string } | string;
};

type SupportTicket = {
  _id: string;
  ticketNumber: string;
  category: SupportCategory;
  subject: string;
  description: string;
  status: "open" | "inProgress" | "resolved" | "rejected";
  priority?: "low" | "medium" | "high";
  order?: { _id?: string; orderNumber?: string } | string | null;
  messages?: SupportMessage[];
  createdAt?: string;
  updatedAt?: string;
};

type CustomerOrder = {
  _id: string;
  orderNumber?: string;
  status?: string;
  total?: number;
};

type QuickHelpIssue = {
  title: string;
  subject: string;
  description: string;
};

const SUPPORT_EMAIL = "dhanjitsingh234@gmail.com";
const SUPPORT_PHONE = "8002382823";
const SUPPORT_PHONE_INTL = "918002382823";

const FAQS: FAQ[] = [
  {
    question: "How can I track my order?",
    answer:
      "Open the My Orders section in your account. Select your order to view its current status and delivery information.",
  },
  {
    question: "Can I cancel my order?",
    answer:
      "You can request cancellation for eligible orders from the My Orders section. Orders already shipped or delivered may not be cancellable.",
  },
  {
    question: "What should I do if my order is delayed?",
    answer:
      "Check your order status first. If your delivery is taking longer than expected, submit a support request with your order details.",
  },
  {
    question: "What if I receive a damaged or incorrect product?",
    answer:
      "Please report the issue through the complaint form. Include your order details and a clear description of the problem.",
  },
  {
    question: "How do refunds work?",
    answer:
      "Refund eligibility depends on the order and payment status. Contact our support team with your order number for assistance.",
  },
  {
    question: "How can I update my delivery address?",
    answer:
      "You can manage your saved delivery addresses from the Addresses section of your account. Changes may not apply to orders already placed.",
  },
  {
    question: "Are farm products fresh?",
    answer:
      "TetariSTORE focuses on farm-fresh products, including milk, eggs, vegetables and other daily essentials. Product availability may vary.",
  },
];

const SUPPORT_CATEGORIES = [
  {
    id: "order" as const,
    title: "Order Issues",
    subtitle: "Order status or cancellation",
    icon: Package,
  },
  {
    id: "payment" as const,
    title: "Payments",
    subtitle: "Payment or refund problems",
    icon: CreditCard,
  },
  {
    id: "delivery" as const,
    title: "Delivery",
    subtitle: "Late or missing deliveries",
    icon: Truck,
  },
  {
    id: "product" as const,
    title: "Product Quality",
    subtitle: "Damaged or incorrect products",
    icon: ShoppingBag,
  },
  {
    id: "other" as const,
    title: "Other Issues",
    subtitle: "Something else",
    icon: CircleHelp,
  },
];

const QUICK_HELP_ISSUES: Record<SupportCategory, QuickHelpIssue[]> = {
  order: [
    {
      title: "Where is my order?",
      subject: "I want to know my order status",
      description:
        "Please tell us your order number and what information you need about your order.",
    },
    {
      title: "I want to cancel my order",
      subject: "Request to cancel my order",
      description: "Please explain why you want to cancel your order.",
    },
    {
      title: "Wrong or missing item",
      subject: "Wrong or missing item in my order",
      description:
        "Please mention which item you ordered and which item was missing or incorrect.",
    },
    {
      title: "Other order problem",
      subject: "Other order-related issue",
      description:
        "Please describe the problem you are facing with your order.",
    },
  ],
  payment: [
    {
      title: "Payment failed",
      subject: "My payment failed",
      description:
        "Please tell us your payment method and what happened when you tried to pay.",
    },
    {
      title: "Money deducted but order not placed",
      subject: "Money deducted but order not confirmed",
      description:
        "Please mention the amount deducted, payment method and approximate transaction time. Do not share your PIN or OTP.",
    },
    {
      title: "Refund not received",
      subject: "My refund has not been received",
      description:
        "Please provide your order number, refund amount and when the refund was initiated.",
    },
    {
      title: "Incorrect amount charged",
      subject: "Incorrect payment amount charged",
      description:
        "Please explain the amount you were charged and what you expected to pay.",
    },
  ],
  delivery: [
    {
      title: "My order is delayed",
      subject: "My order delivery is delayed",
      description:
        "Please tell us your order number and expected delivery date, if available.",
    },
    {
      title: "Order not delivered",
      subject: "My order has not been delivered",
      description:
        "Please tell us your order number and whether you received any delivery notification.",
    },
    {
      title: "Delivery address issue",
      subject: "Problem with my delivery address",
      description:
        "Please explain the address or delivery problem you are experiencing.",
    },
    {
      title: "Package arrived damaged",
      subject: "My delivered package arrived damaged",
      description:
        "Please describe the damage and mention which items were affected.",
    },
  ],
  product: [
    {
      title: "Product quality is poor",
      subject: "Product quality complaint",
      description:
        "Please mention the product name and explain the quality issue you noticed.",
    },
    {
      title: "Product arrived damaged",
      subject: "I received a damaged product",
      description:
        "Please tell us which product arrived damaged and describe its condition.",
    },
    {
      title: "Wrong product received",
      subject: "I received the wrong product",
      description:
        "Please mention the product you ordered and the product you received.",
    },
    {
      title: "Product missing from order",
      subject: "Product missing from my order",
      description: "Please tell us which product is missing from your order.",
    },
  ],
  other: [
    {
      title: "Account or login problem",
      subject: "Account or login issue",
      description:
        "Please explain what happens when you try to access your account.",
    },
    {
      title: "App is not working properly",
      subject: "Problem with the TetariSTORE app",
      description:
        "Please describe what you were doing and what happened in the app.",
    },
    {
      title: "Suggestion or feedback",
      subject: "Suggestion or feedback",
      description:
        "We would love to hear your suggestion or feedback about TetariSTORE.",
    },
    {
      title: "Something else",
      subject: "Other support request",
      description: "Please explain how we can help you.",
    },
  ],
};

const DEFAULT_DESCRIPTION_HINT = "Please explain your issue in detail...";

const getStatusLabel = (status?: string) => {
  switch (status) {
    case "open":
      return "Open";
    case "inProgress":
      return "In Progress";
    case "resolved":
      return "Resolved";
    case "rejected":
      return "Rejected";
    default:
      return status || "Unknown";
  }
};

const getStatusColor = (status?: string) => {
  switch (status) {
    case "open":
      return "#2563EB";
    case "inProgress":
      return "#D97706";
    case "resolved":
      return "#16A34A";
    case "rejected":
      return "#DC2626";
    default:
      return COLORS.muted;
  }
};

const formatDate = (date?: string) => {
  if (!date) return "";
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return "";

  return parsed.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

export default function HelpSupportScreen() {
  const { showToast } = useToast();
  const scrollViewRef = useRef<ScrollView>(null);
  const formPosition = useRef(0);

  const [expandedFAQ, setExpandedFAQ] = useState<number | null>(0);
  const [selectedCategory, setSelectedCategory] =
    useState<SupportCategory>("order");
  const [quickHelpCategory, setQuickHelpCategory] =
    useState<SupportCategory | null>(null);
  const [selectedQuickIssue, setSelectedQuickIssue] = useState("");
  const [descriptionHint, setDescriptionHint] = useState(
    DEFAULT_DESCRIPTION_HINT,
  );

  const [subject, setSubject] = useState("");
  const [complaint, setComplaint] = useState("");
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [loadingTickets, setLoadingTickets] = useState(true);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [orders, setOrders] = useState<CustomerOrder[]>([]);

  const [activeTicket, setActiveTicket] = useState<SupportTicket | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [reply, setReply] = useState("");
  const [sendingReply, setSendingReply] = useState(false);
  const [showOrderOptions, setShowOrderOptions] = useState(false);

  const loadTickets = useCallback(async () => {
    try {
      setLoadingTickets(true);
      const response = await authedFetch("/support");
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to load support requests.");
      }

      setTickets(Array.isArray(data.tickets) ? data.tickets : []);
    } catch (error: any) {
      showToast(error?.message || "Unable to load support requests.", "error");
    } finally {
      setLoadingTickets(false);
    }
  }, [showToast]);

  const loadOrders = useCallback(async () => {
    try {
      setLoadingOrders(true);
      const response = await authedFetch("/orders");
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to load your orders.");
      }

      setOrders(Array.isArray(data.orders) ? data.orders : []);
    } catch {
      setOrders([]);
    } finally {
      setLoadingOrders(false);
    }
  }, []);

  useEffect(() => {
    loadTickets();
    loadOrders();
  }, [loadTickets, loadOrders]);

  const scrollToComplaintForm = () => {
    scrollViewRef.current?.scrollTo({
      y: Math.max(0, formPosition.current - 12),
      animated: true,
    });
  };

  const selectQuickIssue = (
    category: SupportCategory,
    issue: QuickHelpIssue,
  ) => {
    setSelectedCategory(category);
    setQuickHelpCategory(category);
    setSelectedQuickIssue(issue.title);
    setSubject(issue.subject);
    setComplaint("");
    setDescriptionHint(issue.description);

    showToast("Problem selected. Complete the form below.", "success");

    requestAnimationFrame(() => {
      scrollToComplaintForm();
    });
  };

  const changeCategory = (category: SupportCategory) => {
    setSelectedCategory(category);
    setQuickHelpCategory(category);
    setSelectedQuickIssue("");
    setDescriptionHint(DEFAULT_DESCRIPTION_HINT);
  };

  const openContact = async (url: string, errorMessage: string) => {
    try {
      await Linking.openURL(url);
    } catch {
      showToast(errorMessage, "error");
    }
  };

  const handleSubmit = async () => {
    if (!subject.trim()) {
      showToast("Please enter a subject.", "error");
      return;
    }

    if (!complaint.trim()) {
      showToast("Please describe your issue first.", "error");
      return;
    }

    try {
      setSubmitting(true);

      const response = await authedFetch("/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: selectedCategory,
          subject: subject.trim(),
          description: complaint.trim(),
          ...(selectedOrderId ? { orderId: selectedOrderId } : {}),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to submit your complaint.");
      }

      showToast("Your support request has been submitted!", "success");

      setSubject("");
      setComplaint("");
      setSelectedCategory("order");
      setSelectedOrderId(null);
      setShowOrderOptions(false);
      setQuickHelpCategory(null);
      setSelectedQuickIssue("");
      setDescriptionHint(DEFAULT_DESCRIPTION_HINT);

      await loadTickets();
    } catch (error: any) {
      showToast(
        error?.message || "Something went wrong. Please try again.",
        "error",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const openTicket = async (ticketId: string) => {
    try {
      setLoadingDetails(true);
      setActiveTicket(null);
      setReply("");

      const response = await authedFetch(`/support/${ticketId}`);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to open this support request.");
      }

      setActiveTicket(data.ticket);
    } catch (error: any) {
      showToast(error?.message || "Unable to load ticket details.", "error");
    } finally {
      setLoadingDetails(false);
    }
  };

  const handleReply = async () => {
    if (!activeTicket) return;

    if (!reply.trim()) {
      showToast("Please enter a message first.", "error");
      return;
    }

    if (
      activeTicket.status === "resolved" ||
      activeTicket.status === "rejected"
    ) {
      showToast("This ticket is closed and cannot receive replies.", "info");
      return;
    }

    try {
      setSendingReply(true);

      const response = await authedFetch(`/support/${activeTicket._id}/reply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: reply.trim() }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to send your reply.");
      }

      setReply("");
      showToast("Your reply has been sent.", "success");

      await openTicket(activeTicket._id);
      await loadTickets();
    } catch (error: any) {
      showToast(error?.message || "Unable to send your reply.", "error");
    } finally {
      setSendingReply(false);
    }
  };

  const SectionHeading = ({
    title,
    subtitle,
  }: {
    title: string;
    subtitle?: string;
  }) => (
    <View style={styles.sectionHeading}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {subtitle ? <Text style={styles.sectionSubtitle}>{subtitle}</Text> : null}
    </View>
  );

  const QuickHelpCard = ({
    title,
    subtitle,
    icon: Icon,
    active,
    onPress,
  }: {
    title: string;
    subtitle: string;
    icon: any;
    active: boolean;
    onPress: () => void;
  }) => (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.quickCard,
        active && styles.quickCardActive,
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.quickIcon, active && styles.quickIconActive]}>
        <Icon size={21} color={active ? "#FFFFFF" : COLORS.accentText} />
      </View>

      <View style={styles.quickText}>
        <Text style={styles.quickTitle}>{title}</Text>
        <Text style={styles.quickSubtitle}>{subtitle}</Text>
      </View>

      <ChevronDown
        size={18}
        color={active ? COLORS.accentText : COLORS.muted}
        style={{ transform: [{ rotate: active ? "180deg" : "0deg" }] }}
      />
    </Pressable>
  );

  const selectedOrder = orders.find((order) => order._id === selectedOrderId);

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <ScrollView
        ref={scrollViewRef}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.scrollContent}
      >
        <ScreenHeader title="Help & Support" showCart={true} />

        <View style={styles.content}>
          <View style={styles.heroCard}>
            <View style={styles.heroText}>
              <View style={styles.heroBadge}>
                <Headphones size={14} color="#FFFFFF" />
                <Text style={styles.heroBadgeText}>CUSTOMER CARE</Text>
              </View>

              <Text style={styles.heroTitle}>How can we help you?</Text>

              <Text style={styles.heroSubtitle}>
                We're here to help you with your orders, payments, deliveries
                and more.
              </Text>
            </View>

            <View style={styles.heroIcon}>
              <Headphones size={42} color="#FFFFFF" />
            </View>
          </View>

          <SectionHeading
            title="Quick Help"
            subtitle="Choose a topic to see common problems and get guided assistance."
          />

          <View style={styles.quickGrid}>
            {SUPPORT_CATEGORIES.map((item) => {
              const active = quickHelpCategory === item.id;
              const Icon = item.icon;

              return (
                <View key={item.id} style={styles.quickGridItem}>
                  <QuickHelpCard
                    title={item.title}
                    subtitle={item.subtitle}
                    icon={Icon}
                    active={active}
                    onPress={() => {
                      if (active) {
                        setQuickHelpCategory(null);
                        setSelectedQuickIssue("");
                      } else {
                        setSelectedCategory(item.id);
                        setQuickHelpCategory(item.id);
                        setSelectedQuickIssue("");
                        setDescriptionHint(DEFAULT_DESCRIPTION_HINT);
                      }
                    }}
                  />
                </View>
              );
            })}
          </View>

          {quickHelpCategory && (
            <View style={styles.quickIssuePanel}>
              <View style={styles.quickIssueHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.quickIssueTitle}>
                    {
                      SUPPORT_CATEGORIES.find(
                        (item) => item.id === quickHelpCategory,
                      )?.title
                    }
                  </Text>
                  <Text style={styles.quickIssueSubtitle}>
                    Which problem are you facing?
                  </Text>
                </View>

                <Pressable
                  onPress={() => {
                    setQuickHelpCategory(null);
                    setSelectedQuickIssue("");
                  }}
                  style={styles.closeButton}
                >
                  <X size={17} color={COLORS.text} />
                </Pressable>
              </View>

              <View style={styles.quickIssueList}>
                {QUICK_HELP_ISSUES[quickHelpCategory].map((issue) => {
                  const active = selectedQuickIssue === issue.title;

                  return (
                    <Pressable
                      key={issue.title}
                      onPress={() => selectQuickIssue(quickHelpCategory, issue)}
                      style={({ pressed }) => [
                        styles.quickIssueOption,
                        active && styles.quickIssueOptionActive,
                        pressed && styles.pressed,
                      ]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[
                            styles.quickIssueOptionText,
                            active && styles.quickIssueOptionTextActive,
                          ]}
                        >
                          {issue.title}
                        </Text>
                      </View>

                      {active ? (
                        <ShieldCheck size={19} color={COLORS.accentText} />
                      ) : (
                        <ChevronRight size={18} color={COLORS.muted} />
                      )}
                    </Pressable>
                  );
                })}
              </View>

              {selectedQuickIssue ? (
                <View style={styles.quickSelectedNote}>
                  <ShieldCheck size={16} color={COLORS.accentText} />
                  <Text style={styles.quickSelectedNoteText}>
                    Problem selected. Your complaint form has been prepared
                    below. Please review it and add the details.
                  </Text>
                </View>
              ) : (
                <Text style={styles.quickIssueFooter}>
                  Select the option that best describes your problem.
                </Text>
              )}
            </View>
          )}

          <SectionHeading
            title="Contact Support"
            subtitle="Choose the most convenient way to reach our team."
          />

          <View style={styles.sectionCard}>
            <Pressable
              onPress={() =>
                openContact(
                  `https://wa.me/${SUPPORT_PHONE_INTL}?text=${encodeURIComponent("Hello TetariSTORE Support, I need help with my order.")}`,
                  "Unable to open WhatsApp. Please check whether it is installed.",
                )
              }
              style={({ pressed }) => [
                styles.contactRow,
                pressed && styles.pressed,
              ]}
            >
              <View style={[styles.contactIcon, styles.whatsappIcon]}>
                <MessageCircle size={21} color="#16A34A" />
              </View>

              <View style={styles.contactText}>
                <Text style={styles.contactTitle}>WhatsApp Support</Text>
                <Text style={styles.contactSubtitle}>+91 {SUPPORT_PHONE}</Text>
                <Text style={styles.contactDescription}>
                  Chat with our support team
                </Text>
              </View>

              <View style={styles.contactAction}>
                <Text style={styles.contactActionText}>Chat</Text>
                <ArrowRight size={15} color={COLORS.accentText} />
              </View>
            </Pressable>

            <View style={styles.separator} />

            <Pressable
              onPress={() =>
                openContact(
                  `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("TetariSTORE Customer Support")}`,
                  "Unable to open your email application.",
                )
              }
              style={({ pressed }) => [
                styles.contactRow,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.contactIcon}>
                <Mail size={21} color={COLORS.accentText} />
              </View>

              <View style={styles.contactText}>
                <Text style={styles.contactTitle}>Email Support</Text>
                <Text style={styles.contactSubtitle}>{SUPPORT_EMAIL}</Text>
                <Text style={styles.contactDescription}>
                  Send us your questions or complaints
                </Text>
              </View>

              <View style={styles.contactAction}>
                <Text style={styles.contactActionText}>Email</Text>
                <ArrowRight size={15} color={COLORS.accentText} />
              </View>
            </Pressable>

            <View style={styles.separator} />

            <Pressable
              onPress={() =>
                openContact(
                  `tel:+${SUPPORT_PHONE_INTL}`,
                  "Unable to open the phone dialler.",
                )
              }
              style={({ pressed }) => [
                styles.contactRow,
                pressed && styles.pressed,
              ]}
            >
              <View style={[styles.contactIcon, styles.phoneIcon]}>
                <Phone size={21} color="#D97706" />
              </View>

              <View style={styles.contactText}>
                <Text style={styles.contactTitle}>Call Support</Text>
                <Text style={styles.contactSubtitle}>+91 {SUPPORT_PHONE}</Text>
                <Text style={styles.contactDescription}>
                  Talk directly to our customer care team
                </Text>
              </View>

              <View style={styles.contactAction}>
                <Text style={styles.contactActionText}>Call</Text>
                <ArrowRight size={15} color={COLORS.accentText} />
              </View>
            </Pressable>
          </View>

          <SectionHeading
            title="Submit a Complaint"
            subtitle="Tell us what went wrong. We'll help you resolve it."
          />

          <View
            style={styles.sectionCard}
            onLayout={(event) => {
              formPosition.current = event.nativeEvent.layout.y;
            }}
          >
            <Text style={styles.inputLabel}>Issue Category</Text>

            <Text style={styles.formHint}>
              Choose the category that best matches your problem.
            </Text>

            <View style={styles.categoryOptions}>
              {SUPPORT_CATEGORIES.map((item) => {
                const active = selectedCategory === item.id;

                return (
                  <Pressable
                    key={item.id}
                    onPress={() => changeCategory(item.id)}
                    style={[
                      styles.categoryChip,
                      active && styles.categoryChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.categoryChipText,
                        active && styles.categoryChipTextActive,
                      ]}
                    >
                      {item.title}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {selectedQuickIssue ? (
              <View style={styles.selectedIssueInfo}>
                <ShieldCheck size={18} color={COLORS.accentText} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.selectedIssueTitle}>
                    Selected problem
                  </Text>
                  <Text style={styles.selectedIssueText}>
                    {selectedQuickIssue}
                  </Text>
                </View>
              </View>
            ) : null}

            <Text style={styles.inputLabel}>Subject</Text>

            <Text style={styles.fieldHint}>
              Give your complaint a short title.
            </Text>

            <TextInput
              value={subject}
              onChangeText={setSubject}
              placeholder="e.g. My order has not arrived"
              placeholderTextColor={COLORS.muted}
              maxLength={150}
              style={styles.subjectInput}
            />

            <Text style={styles.inputLabel}>Link an Order (Optional)</Text>

            <Text style={styles.fieldHint}>
              Select the order related to your complaint, if applicable.
            </Text>

            <Pressable
              onPress={() => setShowOrderOptions(!showOrderOptions)}
              style={styles.orderSelector}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.orderSelectorTitle}>
                  {selectedOrder
                    ? selectedOrder.orderNumber || "Selected order"
                    : "Select an order"}
                </Text>
                <Text style={styles.orderSelectorSubtitle}>
                  {selectedOrder
                    ? `Status: ${selectedOrder.status || "Unknown"}`
                    : "Choose an order related to your issue"}
                </Text>
              </View>

              {loadingOrders ? (
                <ActivityIndicator size="small" color={COLORS.accent} />
              ) : (
                <ChevronDown size={19} color={COLORS.muted} />
              )}
            </Pressable>

            {showOrderOptions && (
              <View style={styles.orderOptions}>
                <Pressable
                  onPress={() => {
                    setSelectedOrderId(null);
                    setShowOrderOptions(false);
                  }}
                  style={styles.orderOption}
                >
                  <Text style={styles.orderOptionText}>No order selected</Text>
                </Pressable>

                {orders.map((order) => (
                  <Pressable
                    key={order._id}
                    onPress={() => {
                      setSelectedOrderId(order._id);
                      setShowOrderOptions(false);
                    }}
                    style={[
                      styles.orderOption,
                      selectedOrderId === order._id && styles.orderOptionActive,
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.orderOptionText}>
                        {order.orderNumber || order._id}
                      </Text>
                      <Text style={styles.orderOptionSubtext}>
                        {order.status || "Order"}
                        {typeof order.total === "number"
                          ? ` • ₹${order.total}`
                          : ""}
                      </Text>
                    </View>

                    {selectedOrderId === order._id && (
                      <ShieldCheck size={17} color={COLORS.accentText} />
                    )}
                  </Pressable>
                ))}

                {!loadingOrders && orders.length === 0 && (
                  <Text style={styles.noOrdersText}>
                    No orders available to select.
                  </Text>
                )}
              </View>
            )}

            <Text style={styles.inputLabel}>Describe Your Issue</Text>

            <Text style={styles.fieldHint}>
              Please provide enough details so our team can understand and
              resolve your problem.
            </Text>

            <TextInput
              value={complaint}
              onChangeText={setComplaint}
              placeholder={descriptionHint}
              placeholderTextColor={COLORS.muted}
              multiline
              textAlignVertical="top"
              maxLength={3000}
              style={styles.textArea}
            />

            <Text style={styles.characterCount}>
              {complaint.length}/3000 characters
            </Text>

            <Pressable
              onPress={handleSubmit}
              disabled={submitting}
              style={({ pressed }) => [
                styles.submitButton,
                pressed && styles.pressed,
                submitting && styles.disabledButton,
              ]}
            >
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <Send size={17} color="#FFFFFF" />
                  <Text style={styles.submitButtonText}>Submit Complaint</Text>
                  <ArrowRight size={17} color="#FFFFFF" />
                </>
              )}
            </Pressable>

            <View style={styles.privacyNote}>
              <ShieldCheck size={16} color={COLORS.accentText} />
              <Text style={styles.privacyText}>
                Your information is handled securely.
              </Text>
            </View>
          </View>

          <View style={styles.ticketHeading}>
            <View style={{ flex: 1 }}>
              <Text style={styles.sectionTitle}>My Support Requests</Text>
              <Text style={styles.sectionSubtitle}>
                Track your complaints and communicate with our team.
              </Text>
            </View>

            <Pressable
              onPress={loadTickets}
              disabled={loadingTickets}
              style={styles.refreshButton}
            >
              {loadingTickets ? (
                <ActivityIndicator size="small" color={COLORS.accentText} />
              ) : (
                <RefreshCw size={18} color={COLORS.accentText} />
              )}
            </Pressable>
          </View>

          {loadingTickets ? (
            <View style={styles.loadingCard}>
              <ActivityIndicator size="large" color={COLORS.accent} />
              <Text style={styles.loadingText}>
                Loading your support requests...
              </Text>
            </View>
          ) : tickets.length === 0 ? (
            <View style={styles.emptyCard}>
              <View style={styles.emptyIcon}>
                <MessageCircle size={29} color={COLORS.accentText} />
              </View>
              <Text style={styles.emptyTitle}>No Support Requests Yet</Text>
              <Text style={styles.emptySubtitle}>
                Your submitted complaints and their status will appear here.
              </Text>
            </View>
          ) : (
            <View style={styles.ticketList}>
              {tickets.map((ticket) => (
                <Pressable
                  key={ticket._id}
                  onPress={() => openTicket(ticket._id)}
                  style={({ pressed }) => [
                    styles.ticketCard,
                    pressed && styles.pressed,
                  ]}
                >
                  <View style={styles.ticketTopRow}>
                    <Text style={styles.ticketNumber}>
                      {ticket.ticketNumber}
                    </Text>

                    <View
                      style={[
                        styles.statusBadge,
                        {
                          backgroundColor: `${getStatusColor(ticket.status)}15`,
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.statusDot,
                          { backgroundColor: getStatusColor(ticket.status) },
                        ]}
                      />
                      <Text
                        style={[
                          styles.statusText,
                          { color: getStatusColor(ticket.status) },
                        ]}
                      >
                        {getStatusLabel(ticket.status)}
                      </Text>
                    </View>
                  </View>

                  <Text style={styles.ticketSubject}>{ticket.subject}</Text>
                  <Text style={styles.ticketDescription} numberOfLines={2}>
                    {ticket.description}
                  </Text>

                  <View style={styles.ticketBottomRow}>
                    <Text style={styles.ticketDate}>
                      {formatDate(ticket.createdAt)}
                    </Text>
                    <View style={styles.viewTicket}>
                      <Text style={styles.viewTicketText}>View details</Text>
                      <ChevronRight size={15} color={COLORS.accentText} />
                    </View>
                  </View>
                </Pressable>
              ))}
            </View>
          )}

          {loadingDetails && (
            <View style={styles.loadingCard}>
              <ActivityIndicator size="large" color={COLORS.accent} />
              <Text style={styles.loadingText}>Opening support request...</Text>
            </View>
          )}

          {activeTicket && (
            <View style={styles.detailCard}>
              <View style={styles.detailHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.detailLabel}>SUPPORT TICKET</Text>
                  <Text style={styles.detailNumber}>
                    {activeTicket.ticketNumber}
                  </Text>
                </View>

                <Pressable
                  onPress={() => setActiveTicket(null)}
                  style={styles.closeButton}
                >
                  <X size={19} color={COLORS.text} />
                </Pressable>
              </View>

              <View style={styles.detailStatusRow}>
                <View
                  style={[
                    styles.statusBadge,
                    {
                      backgroundColor: `${getStatusColor(activeTicket.status)}15`,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.statusDot,
                      { backgroundColor: getStatusColor(activeTicket.status) },
                    ]}
                  />
                  <Text
                    style={[
                      styles.statusText,
                      { color: getStatusColor(activeTicket.status) },
                    ]}
                  >
                    {getStatusLabel(activeTicket.status)}
                  </Text>
                </View>

                <Text style={styles.ticketDate}>
                  {formatDate(activeTicket.createdAt)}
                </Text>
              </View>

              <Text style={styles.detailSubject}>{activeTicket.subject}</Text>
              <Text style={styles.detailDescription}>
                {activeTicket.description}
              </Text>

              <View style={styles.separator} />
              <Text style={styles.conversationTitle}>Conversation</Text>

              {activeTicket.messages?.length ? (
                activeTicket.messages.map((message, index) => {
                  const isCustomer = message.senderRole === "customer";

                  return (
                    <View
                      key={message._id || `${index}`}
                      style={[
                        styles.messageBubble,
                        isCustomer
                          ? styles.customerMessage
                          : styles.adminMessage,
                      ]}
                    >
                      <Text style={styles.messageSender}>
                        {isCustomer ? "You" : "TetariSTORE Support"}
                      </Text>
                      <Text style={styles.messageText}>{message.message}</Text>
                      {message.createdAt ? (
                        <Text style={styles.messageDate}>
                          {formatDate(message.createdAt)}
                        </Text>
                      ) : null}
                    </View>
                  );
                })
              ) : (
                <Text style={styles.noMessages}>
                  No conversation messages available.
                </Text>
              )}

              {activeTicket.status === "resolved" ||
              activeTicket.status === "rejected" ? (
                <View style={styles.closedNotice}>
                  <ShieldCheck size={18} color={COLORS.accentText} />
                  <Text style={styles.closedNoticeText}>
                    This support ticket is closed.
                  </Text>
                </View>
              ) : (
                <View style={styles.replyContainer}>
                  <Text style={styles.inputLabel}>Send a Reply</Text>
                  <TextInput
                    value={reply}
                    onChangeText={setReply}
                    placeholder="Write your message..."
                    placeholderTextColor={COLORS.muted}
                    multiline
                    textAlignVertical="top"
                    maxLength={3000}
                    style={styles.replyInput}
                  />

                  <Pressable
                    onPress={handleReply}
                    disabled={sendingReply}
                    style={[
                      styles.replyButton,
                      sendingReply && styles.disabledButton,
                    ]}
                  >
                    {sendingReply ? (
                      <ActivityIndicator color="#FFFFFF" />
                    ) : (
                      <>
                        <Send size={16} color="#FFFFFF" />
                        <Text style={styles.submitButtonText}>Send Reply</Text>
                      </>
                    )}
                  </Pressable>
                </View>
              )}
            </View>
          )}

          <SectionHeading
            title="Frequently Asked Questions"
            subtitle="Find quick answers to common questions"
          />

          <View style={styles.sectionCard}>
            {FAQS.map((faq, index) => {
              const isExpanded = expandedFAQ === index;

              return (
                <View key={index}>
                  <Pressable
                    onPress={() => setExpandedFAQ(isExpanded ? null : index)}
                    style={styles.faqQuestion}
                  >
                    <Text style={styles.faqQuestionText}>{faq.question}</Text>
                    <ChevronDown
                      size={19}
                      color={COLORS.muted}
                      style={{
                        transform: [{ rotate: isExpanded ? "180deg" : "0deg" }],
                      }}
                    />
                  </Pressable>

                  {isExpanded && (
                    <View style={styles.faqAnswerBox}>
                      <Text style={styles.faqAnswer}>{faq.answer}</Text>
                    </View>
                  )}

                  {index !== FAQS.length - 1 && (
                    <View style={styles.separator} />
                  )}
                </View>
              );
            })}
          </View>

          <View style={styles.supportNote}>
            <Clock size={19} color={COLORS.accentText} />
            <View style={styles.supportNoteText}>
              <Text style={styles.supportNoteTitle}>We're here to help</Text>
              <Text style={styles.supportNoteSubtitle}>
                Our customer support team will assist you with your TetariSTORE
                experience. You can track your requests and reply directly
                through this page, or contact us through WhatsApp, email or
                phone.
              </Text>
            </View>
          </View>

          <AppFooter />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: 30,
  },
  content: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
  },
  heroCard: {
    backgroundColor: COLORS.accent,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 26,
    overflow: "hidden",
  },
  heroText: {
    flex: 1,
  },
  heroBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    backgroundColor: "rgba(255,255,255,0.18)",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 30,
    marginBottom: 13,
  },
  heroBadgeText: {
    fontSize: 9,
    color: "#FFFFFF",
    fontWeight: "800",
    letterSpacing: 1,
  },
  heroTitle: {
    fontSize: 23,
    lineHeight: 29,
    fontWeight: "900",
    color: "#FFFFFF",
  },
  heroSubtitle: {
    fontSize: 12,
    lineHeight: 19,
    color: "#FFFFFF",
    opacity: 0.9,
    marginTop: 7,
  },
  heroIcon: {
    width: 66,
    height: 66,
    borderRadius: 22,
    backgroundColor: "rgba(255,255,255,0.17)",
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 8,
  },
  sectionHeading: {
    marginBottom: 12,
    marginTop: SPACING.sm,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: COLORS.text,
  },
  sectionSubtitle: {
    fontSize: 12,
    color: COLORS.muted,
    marginTop: 4,
    lineHeight: 18,
  },
  quickGrid: {
    gap: 10,
    marginBottom: 20,
  },
  quickGridItem: {
    width: "100%",
  },
  quickCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 13,
    gap: 12,
    minHeight: 76,
  },
  quickCardActive: {
    borderColor: COLORS.accent,
    backgroundColor: COLORS.bg,
  },
  quickIcon: {
    width: 43,
    height: 43,
    borderRadius: 13,
    backgroundColor: COLORS.bg,
    alignItems: "center",
    justifyContent: "center",
  },
  quickIconActive: {
    backgroundColor: COLORS.accent,
  },
  quickText: {
    flex: 1,
  },
  quickTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: COLORS.text,
  },
  quickSubtitle: {
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 4,
  },
  quickIssuePanel: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    marginTop: -8,
    marginBottom: 23,
  },
  quickIssueHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 13,
  },
  quickIssueTitle: {
    fontSize: 15,
    fontWeight: "900",
    color: COLORS.text,
  },
  quickIssueSubtitle: {
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 5,
  },
  quickIssueList: {
    gap: 8,
  },
  quickIssueOption: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  quickIssueOptionActive: {
    borderColor: COLORS.accent,
    backgroundColor: COLORS.bg,
  },
  quickIssueOptionText: {
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.text,
  },
  quickIssueOptionTextActive: {
    color: COLORS.accentText,
  },
  quickSelectedNote: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 13,
    paddingTop: 11,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  quickSelectedNoteText: {
    flex: 1,
    fontSize: 10,
    lineHeight: 16,
    color: COLORS.accentText,
    fontWeight: "700",
  },
  quickIssueFooter: {
    fontSize: 10,
    lineHeight: 16,
    color: COLORS.muted,
    marginTop: 12,
  },
  sectionCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    marginBottom: 23,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  contactRow: {
    minHeight: 86,
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    paddingVertical: 12,
  },
  contactIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: COLORS.bg,
    justifyContent: "center",
    alignItems: "center",
  },
  whatsappIcon: {
    backgroundColor: "#E8F7EC",
  },
  phoneIcon: {
    backgroundColor: "#FFF4E5",
  },
  contactText: {
    flex: 1,
  },
  contactTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: COLORS.text,
  },
  contactSubtitle: {
    fontSize: 11,
    color: COLORS.accentText,
    fontWeight: "700",
    marginTop: 4,
  },
  contactDescription: {
    fontSize: 10,
    color: COLORS.muted,
    marginTop: 3,
  },
  contactAction: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  contactActionText: {
    fontSize: 10,
    fontWeight: "800",
    color: COLORS.accentText,
  },
  separator: {
    height: 1,
    backgroundColor: COLORS.border,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: "800",
    color: COLORS.text,
    marginTop: 17,
    marginBottom: 10,
  },
  formHint: {
    fontSize: 10,
    color: COLORS.muted,
    lineHeight: 16,
    marginTop: -5,
    marginBottom: 10,
  },
  fieldHint: {
    fontSize: 10,
    color: COLORS.muted,
    marginTop: -5,
    marginBottom: 9,
    lineHeight: 16,
  },
  categoryOptions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  categoryChip: {
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderRadius: 30,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  categoryChipActive: {
    backgroundColor: COLORS.accent,
    borderColor: COLORS.accent,
  },
  categoryChipText: {
    fontSize: 11,
    fontWeight: "700",
    color: COLORS.sub,
  },
  categoryChipTextActive: {
    color: "#FFFFFF",
  },
  selectedIssueInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: 12,
    marginTop: 14,
  },
  selectedIssueTitle: {
    fontSize: 10,
    fontWeight: "800",
    color: COLORS.muted,
  },
  selectedIssueText: {
    fontSize: 12,
    fontWeight: "800",
    color: COLORS.text,
    marginTop: 3,
  },
  subjectInput: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.md,
    paddingHorizontal: 13,
    fontSize: 13,
    color: COLORS.text,
  },
  orderSelector: {
    minHeight: 62,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.md,
    paddingHorizontal: 13,
    paddingVertical: 10,
  },
  orderSelectorTitle: {
    fontSize: 12,
    fontWeight: "800",
    color: COLORS.text,
  },
  orderSelectorSubtitle: {
    fontSize: 10,
    color: COLORS.muted,
    marginTop: 4,
  },
  orderOptions: {
    marginTop: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    overflow: "hidden",
  },
  orderOption: {
    minHeight: 52,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  orderOptionActive: {
    backgroundColor: COLORS.bg,
  },
  orderOptionText: {
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.text,
  },
  orderOptionSubtext: {
    fontSize: 10,
    color: COLORS.muted,
    marginTop: 3,
  },
  noOrdersText: {
    fontSize: 11,
    color: COLORS.muted,
    textAlign: "center",
    padding: 13,
  },
  textArea: {
    minHeight: 125,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.md,
    padding: 13,
    fontSize: 13,
    color: COLORS.text,
    lineHeight: 20,
  },
  characterCount: {
    fontSize: 10,
    color: COLORS.muted,
    textAlign: "right",
    marginTop: 6,
  },
  submitButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    backgroundColor: COLORS.accent,
    borderRadius: RADIUS.md,
    paddingVertical: 15,
    marginTop: 16,
  },
  submitButtonText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800",
  },
  disabledButton: {
    opacity: 0.6,
  },
  privacyNote: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    marginTop: 13,
    marginBottom: 15,
  },
  privacyText: {
    fontSize: 10,
    color: COLORS.muted,
  },
  ticketHeading: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: SPACING.sm,
    marginBottom: 12,
    gap: 10,
  },
  refreshButton: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: "center",
    justifyContent: "center",
  },
  loadingCard: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 25,
    marginBottom: 20,
    gap: 10,
  },
  loadingText: {
    fontSize: 11,
    color: COLORS.muted,
  },
  emptyCard: {
    alignItems: "center",
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 24,
    marginBottom: 20,
  },
  emptyIcon: {
    width: 58,
    height: 58,
    borderRadius: 20,
    backgroundColor: COLORS.bg,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 13,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: COLORS.text,
  },
  emptySubtitle: {
    fontSize: 11,
    color: COLORS.muted,
    textAlign: "center",
    lineHeight: 18,
    marginTop: 7,
  },
  ticketList: {
    gap: 11,
    marginBottom: 20,
  },
  ticketCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
  },
  ticketTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  ticketNumber: {
    fontSize: 10,
    fontWeight: "800",
    color: COLORS.accentText,
  },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 30,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 10,
  },
  statusText: {
    fontSize: 10,
    fontWeight: "800",
  },
  ticketSubject: {
    fontSize: 14,
    fontWeight: "800",
    color: COLORS.text,
    marginTop: 12,
  },
  ticketDescription: {
    fontSize: 11,
    color: COLORS.sub,
    lineHeight: 18,
    marginTop: 6,
  },
  ticketBottomRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 14,
    gap: 8,
  },
  ticketDate: {
    fontSize: 9,
    color: COLORS.muted,
  },
  viewTicket: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  viewTicketText: {
    fontSize: 10,
    fontWeight: "800",
    color: COLORS.accentText,
  },
  detailCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 15,
    marginBottom: 22,
  },
  detailHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  detailLabel: {
    fontSize: 9,
    fontWeight: "800",
    color: COLORS.muted,
    letterSpacing: 1,
  },
  detailNumber: {
    fontSize: 13,
    fontWeight: "900",
    color: COLORS.accentText,
    marginTop: 4,
  },
  closeButton: {
    width: 35,
    height: 35,
    borderRadius: 12,
    backgroundColor: COLORS.bg,
    alignItems: "center",
    justifyContent: "center",
  },
  detailStatusRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 15,
  },
  detailSubject: {
    fontSize: 16,
    fontWeight: "900",
    color: COLORS.text,
    marginTop: 15,
  },
  detailDescription: {
    fontSize: 12,
    color: COLORS.sub,
    lineHeight: 20,
    marginTop: 8,
    marginBottom: 16,
  },
  conversationTitle: {
    fontSize: 14,
    fontWeight: "900",
    color: COLORS.text,
    marginTop: 16,
    marginBottom: 13,
  },
  messageBubble: {
    maxWidth: "90%",
    borderRadius: 14,
    padding: 12,
    marginBottom: 11,
  },
  customerMessage: {
    alignSelf: "flex-end",
    backgroundColor: COLORS.bg,
    borderBottomRightRadius: 4,
  },
  adminMessage: {
    alignSelf: "flex-start",
    backgroundColor: "#E8F5E9",
    borderBottomLeftRadius: 4,
  },
  messageSender: {
    fontSize: 10,
    fontWeight: "900",
    color: COLORS.text,
    marginBottom: 5,
  },
  messageText: {
    fontSize: 12,
    lineHeight: 19,
    color: COLORS.text,
  },
  messageDate: {
    fontSize: 9,
    color: COLORS.muted,
    marginTop: 7,
  },
  noMessages: {
    fontSize: 11,
    color: COLORS.muted,
    marginBottom: 14,
  },
  replyContainer: {
    marginTop: 10,
  },
  replyInput: {
    minHeight: 95,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.md,
    padding: 12,
    fontSize: 12,
    color: COLORS.text,
    lineHeight: 19,
  },
  replyButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: COLORS.accent,
    borderRadius: RADIUS.md,
    paddingVertical: 13,
    marginTop: 11,
  },
  closedNotice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.md,
    padding: 12,
    marginTop: 14,
  },
  closedNoticeText: {
    fontSize: 11,
    color: COLORS.sub,
    fontWeight: "700",
  },
  faqQuestion: {
    minHeight: 58,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 13,
  },
  faqQuestionText: {
    flex: 1,
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.text,
    lineHeight: 19,
  },
  faqAnswerBox: {
    paddingBottom: 15,
    paddingRight: 22,
  },
  faqAnswer: {
    fontSize: 12,
    color: COLORS.sub,
    lineHeight: 20,
  },
  supportNote: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    padding: 15,
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 10,
  },
  supportNoteText: {
    flex: 1,
  },
  supportNoteTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: COLORS.text,
  },
  supportNoteSubtitle: {
    fontSize: 11,
    color: COLORS.muted,
    lineHeight: 18,
    marginTop: 5,
  },
  pressed: {
    opacity: 0.7,
  },
});
