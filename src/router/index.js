import { createRouter, createWebHistory } from 'vue-router'
import { isChunkLoadError, reloadInto } from '@/services/staleBuild'

const PublicLayout = () => import('@/views/public/PublicLayout.vue')
const AdminLayout = () => import('@/views/admin/AdminLayout.vue')

const routes = [
  {
    path: '/',
    component: PublicLayout,
    children: [
      { path: '', name: 'home', component: () => import('@/views/public/Home.vue') },
      { path: 'plantel', name: 'plantel', component: () => import('@/views/public/Roster.vue') },
      { path: 'campeonatos', name: 'campeonatos', component: () => import('@/views/public/Championships.vue') },
      { path: 'galeria', name: 'galeria', component: () => import('@/views/public/Gallery.vue') },
      { path: ':pathMatch(.*)*', name: 'notfound', component: () => import('@/views/public/NotFound.vue') },
    ],
  },
  {
    path: '/admin',
    component: AdminLayout,
    children: [
      { path: '', redirect: { name: 'admin-portada' } },
      { path: 'portada', name: 'admin-portada', component: () => import('@/views/admin/Cover.vue') },
      { path: 'jugadores', name: 'admin-jugadores', component: () => import('@/views/admin/Players.vue') },
      { path: 'campeonatos', name: 'admin-campeonatos', component: () => import('@/views/admin/AdminChampionships.vue') },
      { path: 'galeria', name: 'admin-galeria', component: () => import('@/views/admin/AdminGallery.vue') },
      { path: 'excel', name: 'admin-excel', component: () => import('@/views/admin/AdminExcel.vue') },
    ],
  },
]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior() {
    return { top: 0 }
  },
})

// Pestaña abierta desde antes de una publicación: la sección pedida ya no existe con ese
// nombre de archivo. Se recarga directo en el destino (la copia de trabajo del panel vive
// en localStorage, así que no se pierde nada).
router.onError((err, to) => {
  if (isChunkLoadError(err)) reloadInto(to.fullPath)
})

export default router
