<script setup lang="ts">
import { computed, ref, reactive, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import type { NavigationMenuItem } from "@nuxt/ui";
import { useAuthStore } from "~/stores/auth.store";

const route = useRoute();
const router = useRouter();
const store = useAuthStore();

const showMobileMenu = ref(false);

// Logout
async function logout() {
	const confirmLogout = confirm("Are you sure you want to logout?");
	if (!confirmLogout) return;

	const success = await store.logout();

	if (success) {
		showMobileMenu.value = false;
		await router.push("/user-login");
	} else {
		alert(store.errorMessage || "Logout failed. Please try again.");
	}
}

// Desktop menu items
const items = computed<NavigationMenuItem[]>(() => [
	{
		label: "Home",
		to: "/user",
		active: route.path === "/user",
		icon: "i-lucide-book-open",
	},
	{
		label: "Scholarship Programs",
		to: "/user/scholarships",
		active: route.path.startsWith("/user/scholarships") || route.path.startsWith("/user/portal"),
		icon: "i-lucide-book",
	},
	{
		label: "Approved Applicants",
		to: "/user/user-dashboard",
		active: route.path.startsWith("/user/user-dashboard"),
		icon: "i-lucide-users",
	},
	{
		label: "Scholarship Payout",
		to: "/user/user-liquidation",
		icon: "i-lucide-wallet",
		active: route.path.startsWith("/user/user-liquidation"),
	},
]);

// Mobile dropdown state
const mobileOpen = reactive<Record<string, boolean>>({});

function toggleMenu(label?: string) {
	if (!label) return;
	mobileOpen[label] = !mobileOpen[label];
}

// Close mobile menu when navigating
watch(
	() => route.fullPath,
	() => {
		showMobileMenu.value = false;
	},
);
</script>

<template>
	<div class="relative flex h-dvh min-w-0 flex-col overflow-hidden bg-slate-50 dark:bg-slate-950">
		<!-- HEADER -->
		<UHeader
			:toggle="false"
			class="shrink-0"
		>
			<template #title>
				<div class="flex min-w-0 items-center gap-2">
					<NuxtImg
						src="/ai-logo.png"
						alt="CPSU Logo"
						width="38"
						height="38"
						class="shrink-0 object-contain"
					/>

					<div class="text-sm font-semibold sm:text-base">CPSU Scholarship</div>
				</div>
			</template>

			<!-- DESKTOP NAVIGATION -->
			<div class="hidden min-w-0 flex-1 justify-center xl:flex">
				<UNavigationMenu :items="items" />
			</div>

			<!-- RIGHT SIDE -->
			<template #right>
				<div class="flex shrink-0 items-center gap-1 sm:gap-2">
					<UColorModeButton />

					<!-- DESKTOP LOGOUT -->
					<UButton
						label="Logout"
						icon="i-lucide-log-out"
						color="error"
						variant="ghost"
						class="hidden xl:inline-flex"
						@click="logout"
					/>

					<!-- MOBILE MENU BUTTON -->
					<UButton
						:icon="showMobileMenu ? 'i-lucide-x' : 'i-lucide-menu'"
						color="neutral"
						variant="ghost"
						size="lg"
						class="xl:hidden"
						aria-label="Toggle navigation menu"
						:aria-expanded="showMobileMenu"
						@click="showMobileMenu = !showMobileMenu"
					/>
				</div>
			</template>
		</UHeader>

		<!-- MOBILE NAVIGATION -->
		<Transition name="fade">
			<div
				v-if="showMobileMenu"
				class="absolute inset-0 z-50 flex min-h-0 flex-col bg-white dark:bg-slate-900 xl:hidden"
			>
				<!-- MOBILE MENU HEADER -->
				<div
					class="flex shrink-0 items-center justify-between border-b border-slate-200 p-4 dark:border-slate-800"
				>
					<div class="flex items-center gap-3">
						<NuxtImg
							src="/ai-logo.png"
							alt="CPSU Logo"
							width="38"
							height="38"
							class="object-contain"
						/>

						<div>
							<h2 class="text-sm font-semibold">CPSU Scholarship</h2>

							<p class="text-xs text-slate-500">Student Portal</p>
						</div>
					</div>

					<UButton
						icon="i-lucide-x"
						color="neutral"
						variant="ghost"
						size="lg"
						aria-label="Close navigation menu"
						@click="showMobileMenu = false"
					/>
				</div>

				<!-- MOBILE MENU CONTENT -->
				<div class="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
					<ul class="space-y-2">
						<li
							v-for="(item, index) in items"
							:key="String(item.label ?? item.to ?? index)"
						>
							<!-- PARENT WITH CHILDREN -->
							<button
								v-if="item.children"
								class="flex w-full items-center justify-between rounded-lg px-4 py-3 text-left font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
								@click="toggleMenu(item.label)"
							>
								<span class="flex items-center gap-3">
									<UIcon
										v-if="item.icon"
										:name="item.icon"
										class="size-5"
									/>

									{{ item.label }}
								</span>

								<UIcon
									name="i-lucide-chevron-down"
									class="size-4 transition-transform duration-200"
									:class="{
										'rotate-180': item.label && mobileOpen[item.label],
									}"
								/>
							</button>

							<!-- NAVIGATION LINK -->
							<NuxtLink
								v-else
								:to="item.to"
								:class="[
									'block rounded-lg px-4 py-3 text-sm font-medium transition-colors',
									item.active
										? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400'
										: 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800',
								]"
								@click="showMobileMenu = false"
							>
								<span class="flex items-center gap-3">
									<UIcon
										v-if="item.icon"
										:name="item.icon"
										class="size-5 shrink-0"
									/>

									{{ item.label }}
								</span>
							</NuxtLink>

							<!-- CHILDREN -->
							<Transition name="slide-fade">
								<div
									v-if="item.children && item.label && mobileOpen[item.label]"
									class="flex flex-col gap-1 pl-8"
								>
									<NuxtLink
										v-for="child in item.children"
										:key="child.label"
										:to="child.to"
										class="block rounded-lg px-4 py-3 text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
										@click="showMobileMenu = false"
									>
										{{ child.label }}
									</NuxtLink>
								</div>
							</Transition>
						</li>
					</ul>

					<!-- MOBILE LOGOUT -->
					<div class="mt-6 border-t border-slate-200 pt-4 dark:border-slate-800">
						<UButton
							label="Logout"
							icon="i-lucide-log-out"
							color="error"
							variant="soft"
							size="lg"
							block
							@click="logout"
						/>
					</div>
				</div>
			</div>
		</Transition>

		<!-- SCROLLABLE PAGE CONTENT -->
		<main
			class="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain p-2 sm:p-4"
		>
			<slot />
		</main>
	</div>
</template>

<style scoped>
.fade-enter-active,
.fade-leave-active {
	transition: opacity 0.2s ease;
}

.fade-enter-from,
.fade-leave-to {
	opacity: 0;
}

.slide-fade-enter-active,
.slide-fade-leave-active {
	transition: all 0.2s ease;
}

.slide-fade-enter-from,
.slide-fade-leave-to {
	opacity: 0;
	transform: translateY(-5px);
}
</style>
