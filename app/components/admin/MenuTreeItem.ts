import AdminDragHandle from '~/components/admin/DragHandle.vue'
import { computed, defineComponent, h, type PropType } from 'vue'
import { UDropdownMenu, UIcon } from '#components'
import type { MenuItem, MenuItemType } from '~~/types/dto/menu'

export const MenuTreeItem = defineComponent({
  name: 'MenuTreeItem',
  props: {
    item: { type: Object as PropType<MenuItem>, required: true },
    childCount: { type: Number, default: 0 },
    groupOpen: { type: Boolean, default: false },
    selectedItemId: { type: Number as PropType<number | null>, default: null },
    canMoveUp: { type: Boolean, default: false },
    canMoveDown: { type: Boolean, default: false },
    canIndent: { type: Boolean, default: false },
    canOutdent: { type: Boolean, default: false },
    canAddChild: { type: Boolean, default: false },
    isChild: { type: Boolean, default: false },
    typeLabel: {
      type: Function as PropType<(value: MenuItemType) => string>,
      required: true
    },
    itemUrl: { type: Function as PropType<(item: MenuItem) => string>, required: true },
    itemIcon: { type: Function as PropType<(item: MenuItem) => string>, required: true }
  },
  emits: ['select', 'toggle-group', 'add-child', 'move', 'indent', 'outdent', 'duplicate', 'delete'],
  setup(props, { emit }) {
    const moveActions = computed(() => [
      { label: '上移', icon: 'i-lucide-arrow-up', disabled: !props.canMoveUp, onSelect: () => emit('move', props.item, -1) },
      { label: '下移', icon: 'i-lucide-arrow-down', disabled: !props.canMoveDown, onSelect: () => emit('move', props.item, 1) }
    ])
    const deleteAction = {
      label: '删除', icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: () => emit('delete', props.item.id)
    }

    return () =>
      h(
        'article',
        {
          class: [
            'menu-node',
            props.isChild ? 'is-child' : '',
            props.selectedItemId === props.item.id ? 'is-active' : '',
            !props.item.isVisible ? 'is-muted' : ''
          ]
        },
        [
          h(AdminDragHandle, {
            label: props.item.title || '菜单项',
            class: props.isChild ? 'menu-child-handle' : 'menu-root-handle'
          }),
          props.childCount
            ? h('button', {
                type: 'button',
                class: 'node-fold',
                'aria-label': `${props.groupOpen ? '折叠' : '展开'}${props.item.title || '未命名菜单'}的子菜单`,
                'aria-expanded': props.groupOpen,
                'aria-controls': `menu-children-${props.item.id}`,
                onClick: () => emit('toggle-group', props.item)
              }, [h(UIcon, { name: 'i-lucide-chevron-right', class: 'size-4', 'aria-hidden': 'true' })])
            : h('span', { class: 'node-fold', 'aria-hidden': 'true' }),
          h('button', {
            type: 'button',
            class: 'node-select',
            'aria-current': props.selectedItemId === props.item.id ? 'true' : undefined,
            onClick: () => emit('select', props.item)
          }, [
            h('span', { class: 'node-icon' }, [
              h(UIcon, { name: props.itemIcon(props.item), class: 'size-5', 'aria-hidden': 'true' })
            ]),
            h('span', { class: 'node-content' }, [
              h('span', { class: 'node-heading' }, [
                h('strong', props.item.title || '未命名菜单'),
                props.childCount ? h('span', { class: 'node-child-count' }, `${props.childCount} 项`) : null
              ]),
              h('small', [
                props.itemUrl(props.item),
                props.item.targetBlank
                  ? h(UIcon, { name: 'i-lucide-external-link', class: 'size-3' })
                  : null
              ])
            ])
          ]),
          props.canAddChild
            ? h('button', {
                type: 'button',
                class: 'node-add-child',
                title: '添加子菜单',
                'aria-label': `为${props.item.title || '未命名菜单'}添加子菜单`,
                onClick: () => emit('add-child', props.item)
              }, [h(UIcon, { name: 'i-lucide-plus', class: 'size-4', 'aria-hidden': 'true' })])
            : null,
          h('div', { class: 'node-tools' }, [
            ...moveActions.value.map((action) => h('button', {
              key: action.label,
              type: 'button',
              title: action.label,
              disabled: action.disabled,
              onClick: action.onSelect
            }, [h(UIcon, { name: action.icon, class: 'size-4' })])),
            h('span', { class: 'node-tool-divider' }),
            h(
              'button',
              {
                type: 'button',
                class: 'node-danger-tool',
                title: deleteAction.label,
                onClick: deleteAction.onSelect
              },
              [h(UIcon, { name: deleteAction.icon, class: 'size-4' })]
            )
          ]),
          h(UDropdownMenu, { items: [moveActions.value, [deleteAction]], content: { align: 'end' } }, {
            default: () => h('button', {
              type: 'button',
              class: 'node-more',
              'aria-label': `${props.item.title || '未命名菜单'}的更多操作`
            }, [h(UIcon, { name: 'i-lucide-ellipsis', class: 'size-4', 'aria-hidden': 'true' })])
          })
        ]
      )
  }
})
