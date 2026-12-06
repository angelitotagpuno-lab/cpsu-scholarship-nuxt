<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRoute } from "vue-router";
import type { NavigationMenuItem } from "@nuxt/ui";
import { useAuthStore } from "~/stores/auth.store";

const collapsed = ref(false);
const mobileOpen = ref(false);
const showLogoutModal = ref(false);
const isLoggingOut = ref(false);

const route = useRoute();
const store = useAuthStore();
const toast = useToast();

// Close mobile navigation after changing pages.
watch(
	() => route.fullPath,
	() => {
		mobileOpen.value = false;
	},
);

async function logout() {
	if (isLoggingOut.value) return;

	isLoggingOut.value = true;

	try {
		const success = await store.logout("/login");

		if (success) {
			showLogoutModal.value = false;
			mobileOpen.value = false;
		} else {
			toast.add({
				title: "Logout failed",
				description: store.errorMessage || "Please try again.",
				color: "error",
			});
		}
	} finally {
		isLoggingOut.value = false;
	}
}

function openLogoutConfirm() {
	mobileOpen.value = false;
	showLogoutModal.value = true;
}

const items: NavigationMenuItem[][] = [
	[
		{
			label: "Dashboard",
			icon: "i-lucide-layout-dashboard",
			to: "/admin/home",
		},
		{
			label: "Personnel",
			icon: "i-lucide-id-card",
			to: "/admin/personnel",
		},
		{
			label: "Programs",
			icon: "i-lucide-grid",
			to: "/admin/scholarship",
		},
		{
			label: "Student Roster",
			icon: "i-lucide-clipboard-list",
			to: "/admin/student-roster",
		},
		{
			label: "Students",
			icon: "i-lucide-graduation-cap",
			type: "trigger",
			children: [
				{
					label: "Applicants",
					icon: "i-lucide-file-user",
					to: "/admin/applicants",
				},
				{
					label: "Analytics",
					icon: "i-lucide-chart-no-axes-combined",
					to: "/admin/applicants/analytics",
				},
				{
					label: "Recommendations",
					icon: "i-lucide-file-check-2",
					to: "/admin/applicants/recommendations",
				},
				{
					label: "Scholars",
					icon: "i-lucide-medal",
					to: "/admin/scholars",
				},
			],
		},
		{
			label: "Courses",
			icon: "i-lucide-book-open",
			to: "/admin/courses",
		},
		{
			label: "Scholarship Tracking",
			icon: "i-lucide-clipboard-list",
			to: "/admin/scholarship-tracking",
		},
		{
			label: "Files",
			icon: "i-lucide-folder-open",
			to: "/admin/files",
		},
		{
			label: "Liquidation Records",
			icon: "i-lucide-receipt-text",
			type: "trigger",
			children: [
				{
					label: "TDP",
					icon: "i-lucide-file-spreadsheet",
					to: "/admin/liquidation/tdp",
				},
				{
					label: "TES",
					icon: "i-lucide-file-text",
					to: "/admin/liquidation/tes",
				},
			],
		},
	],
];

function markActiveItems(menuItems: NavigationMenuItem[]): NavigationMenuItem[] {
	return menuItems.map((item) => {
		const children = item.children ? markActiveItems(item.children) : undefined;

		const hasActiveChild = children?.some((child) => child.active) ?? false;

		const isActive = route.path === item.to;

		return {
			...item,
			active: isActive || hasActiveChild,
			defaultOpen: item.type === "trigger" ? hasActiveChild || item.defaultOpen : undefined,
			children,
		};
	});
}

const reactiveItems = computed(() => items.map((group) => markActiveItems(group)));

const navigationUi = {
	link: "rounded-md text-slate-600 hover:bg-emerald-50 hover:text-emerald-700 dark:text-slate-300 dark:hover:bg-emerald-950/40 dark:hover:text-emerald-300",
	linkLeadingIcon:
		"text-slate-400 group-data-[active=true]:text-emerald-600 dark:group-data-[active=true]:text-emerald-400",
	linkLabel: "font-medium",
};
</script>

<template>
	<UDashboardGroup class="h-dvh overflow-hidden bg-slate-50 dark:bg-slate-950">
		<!-- RESPONSIVE SIDEBAR -->
		<UDashboardSidebar
			v-model:collapsed="collapsed"
			v-model:open="mobileOpen"
			collapsible
			resizable
			mode="slideover"
			class="bg-white dark:bg-slate-900"
			:ui="{
				root: 'border-r border-slate-200 dark:border-slate-800',
				header: 'border-b border-slate-200 dark:border-slate-800',
				body: 'min-h-0 overflow-y-auto',
				footer: 'border-t border-slate-200 dark:border-slate-800',
			}"
		>
			<!-- SIDEBAR HEADER -->
			<template #header="{ collapsed: sidebarCollapsed }">
				<div class="flex w-full items-center justify-center p-3">
					<div
						v-if="!sidebarCollapsed || mobileOpen"
						class="flex items-center gap-2"
					>
						<div class="shrink-0 rounded-md bg-emerald-600 p-2 text-white">
							<UIcon
								name="i-lucide-shield-check"
								class="size-5"
							/>
						</div>

						<div class="min-w-0">
							<h1 class="text-base font-bold tracking-wide text-slate-900 dark:text-white">
								Admin Panel
							</h1>

							<p class="text-xs text-slate-500 dark:text-slate-400">Scholarship System</p>
						</div>
					</div>

					<UIcon
						v-else
						name="i-lucide-shield-check"
						class="size-6 text-emerald-600"
					/>
				</div>
			</template>

			<!-- NAVIGATION LINKS -->
			<template #default="{ collapsed: sidebarCollapsed }">
				<div class="flex min-h-0 flex-1 flex-col gap-4 py-2">
					<UNavigationMenu
						:collapsed="mobileOpen ? false : sidebarCollapsed"
						:items="reactiveItems"
						orientation="vertical"
						class="w-full px-2"
						:ui="navigationUi"
					/>

					<div
						v-if="!sidebarCollapsed || mobileOpen"
						class="mt-auto px-3"
					>
						<div class="rounded-lg bg-slate-50 p-2 dark:bg-slate-800/70">
							<UColorModeButton class="w-full justify-start" />
						</div>
					</div>
				</div>
			</template>

			<!-- SIDEBAR FOOTER -->
			<template #footer="{ collapsed: sidebarCollapsed }">
				<UButton
					:label="sidebarCollapsed && !mobileOpen ? undefined : 'Logout'"
					icon="i-lucide-log-out"
					color="neutral"
					variant="ghost"
					aria-label="Logout"
					class="w-full justify-start text-slate-600 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:text-slate-300 dark:hover:bg-rose-950/30 dark:hover:text-rose-300"
					:block="sidebarCollapsed && !mobileOpen"
					@click="openLogoutConfirm"
				/>
			</template>
		</UDashboardSidebar>

		<!-- MAIN DASHBOARD PANEL -->
		<UDashboardPanel class="min-w-0 flex flex-col overflow-hidden bg-slate-50 dark:bg-slate-950">
			<!-- MOBILE NAVBAR -->
			<header
				class="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-3 py-3 dark:border-slate-800 dark:bg-slate-900 lg:hidden"
			>
				<div class="flex min-w-0 items-center gap-3">
					<!-- HAMBURGER BUTTON -->
					<UButton
						icon="i-lucide-menu"
						color="neutral"
						variant="ghost"
						size="lg"
						aria-label="Open navigation menu"
						:aria-expanded="mobileOpen"
						@click="mobileOpen = !mobileOpen"
					/>

					<div class="shrink-0 rounded-md bg-emerald-600 p-2 text-white">
						<UIcon
							name="i-lucide-shield-check"
							class="size-5"
						/>
					</div>

					<div class="min-w-0">
						<h1 class="truncate text-sm font-bold text-slate-900 dark:text-white">Admin Panel</h1>

						<p class="truncate text-xs text-slate-500 dark:text-slate-400">Scholarship System</p>
					</div>
				</div>

				<UColorModeButton class="shrink-0" />
			</header>

			<!-- PAGE CONTENT -->
			<main class="min-h-0 min-w-0 flex-1 overflow-y-auto">
				<slot />
			</main>
		</UDashboardPanel>

		<!-- LOGOUT CONFIRMATION MODAL -->
		<UModal
			v-model:open="showLogoutModal"
			title="Confirm Logout"
			:dismissible="!isLoggingOut"
			:close="!isLoggingOut"
		>
			<template #body>
				<div class="space-y-5">
					<div
						class="rounded-lg bg-rose-50 p-4 ring-1 ring-rose-100 dark:bg-rose-950/30 dark:ring-rose-900"
					>
						<div class="flex items-start gap-3">
							<div class="shrink-0 rounded-md bg-rose-600 p-2 text-white">
								<UIcon
									name="i-lucide-log-out"
									class="size-5"
								/>
							</div>

							<div>
								<h3 class="text-base font-semibold text-slate-900 dark:text-white">
									Log out of admin panel?
								</h3>

								<p class="text-sm text-slate-500 dark:text-slate-400">
									You will be redirected to the login page.
								</p>
							</div>
						</div>
					</div>

					<div
						class="flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-800"
					>
						<UButton
							label="Cancel"
							color="neutral"
							variant="outline"
							:disabled="isLoggingOut"
							@click="showLogoutModal = false"
						/>

						<UButton
							label="Logout"
							icon="i-lucide-log-out"
							color="error"
							:loading="isLoggingOut"
							:disabled="isLoggingOut"
							@click="logout"
						/>
					</div>
				</div>
			</template>
		</UModal>
	</UDashboardGroup>
</template>
