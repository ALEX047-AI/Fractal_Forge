import type { Dict } from '../index';

const gallery: Dict = {
  'gal.search': ['Поиск по названию или семейству', 'Search by name or family'],
  'gal.saveCurrent': ['Сохранить текущий вид', 'Save current view'],
  'gal.saveAs': ['Название:', 'Name:'],
  'gal.saveHint': [
    'Сохраняется в библиотеку на сервере вместе с палитрой',
    'Saved to the server library together with the palette'
  ],
  'gal.rename': ['Переименовать', 'Rename'],
  'gal.unfavorite': ['Убрать из избранного', 'Remove from favourites'],
  'gal.empty': ['Ничего не найдено', 'Nothing found'],
  'gal.emptyHint': ['Измените фильтр или строку поиска.', 'Change the filter or the search query.'],
  'gal.emptyFavorites': [
    'Отметьте звёздочкой пресет или сохранённый вид — он появится здесь.',
    'Star a preset or a saved view and it will appear here.'
  ],
  'gal.deleteTitle': ['Удалить «{name}»?', 'Delete “{name}”?'],
  'gal.deleteSaved': [
    'Запись будет удалена из библиотеки на сервере. Действие необратимо.',
    'The record will be removed from the server library. This cannot be undone.'
  ],
  'gal.deleteProject': [
    'Элемент будет удалён из текущего проекта (изменение попадёт в проект при сохранении).',
    'The item will be removed from the current project (the change is stored when the project is saved).'
  ],

  'gal.filter.all': ['Все', 'All'],
  'gal.filter.escape': ['Escape-time', 'Escape-time'],
  'gal.filter.newton': ['Ньютон', 'Newton'],
  'gal.filter.lyapunov': ['Ляпунов', 'Lyapunov'],
  'gal.filter.geometric': ['Геометрические', 'Geometric'],
  'gal.filter.ifs': ['IFS', 'IFS'],
  'gal.filter.user': ['Мои', 'Mine'],
  'gal.filter.favorites': ['Избранное', 'Favourites'],

  'gal.source.preset': ['пресет', 'preset'],
  'gal.source.saved': ['библиотека', 'library'],
  'gal.source.bookmark': ['закладка', 'bookmark'],
  'gal.source.discovery': ['находка', 'discovery'],

  'gal.groupSaved': ['Сохранённые виды (библиотека сервера)', 'Saved views (server library)'],
  'gal.groupSavedHint': [
    'Пока пусто. Нажмите «Сохранить текущий вид» или отметьте звёздочкой любой элемент.',
    'Empty so far. Use “Save current view” or star any item.'
  ],
  'gal.groupBookmarks': ['Закладки проекта «{name}»', 'Bookmarks of project “{name}”'],
  'gal.groupBookmarksHint': [
    'В текущем проекте нет закладок. Добавить закладку можно в студии.',
    'The current project has no bookmarks. Add them in the Studio.'
  ],
  'gal.groupDiscoveries': ['Сохранённые находки (поиск фракталов)', 'Saved discoveries (Discovery)'],
  'gal.groupDiscoveriesHint': [
    'Сохраните кандидатов в разделе «Поиск фракталов» — они появятся здесь с миниатюрами.',
    'Save candidates in Discovery and they will appear here with thumbnails.'
  ]
};

export default gallery;
