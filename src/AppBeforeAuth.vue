<template>
  <f7-app v-bind="appParams">
    <f7-view main url="/" />
  </f7-app>
</template>

<script setup>
import { onMounted, onBeforeUnmount } from 'vue';
import { f7ready } from 'framework7-vue/bundle';
import routes from './routes.js';

const appParams = {
  name: 'TaskFlow',
  id: 'com.taskflow.app',
  theme: 'auto',
  routes,
};

let framework7App;

function releasePageFocus(page) {
  const focusedElement = document.activeElement;

  if (
    focusedElement instanceof HTMLElement &&
    page.el.contains(focusedElement)
  ) {
    focusedElement.blur();
  }
}

function focusPageHeading(page) {
  const heading = page.el.querySelector(
    '.page-heading h1, .tf3-hero h1',
  );

  if (heading instanceof HTMLElement) {
    heading.setAttribute('tabindex', '-1');
    heading.focus({ preventScroll: true });
  }
}

onMounted(() => {
  f7ready(app => {
    framework7App = app;
    app.on('pageBeforeOut', releasePageFocus);
    app.on('pageAfterIn', focusPageHeading);
  });
});

onBeforeUnmount(() => {
  if (!framework7App) return;
  framework7App.off('pageBeforeOut', releasePageFocus);
  framework7App.off('pageAfterIn', focusPageHeading);
});
</script>
