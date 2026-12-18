// Actions
import {types} from './actions';
	

const initialState = {
	tenants: [],
	current: null,
	dropdownMenuPlugins: [],
}

export default function reducer(state = initialState, action) {
	switch (action.type) {

		case types.TENANTS_CHANGED:
			return {
				...state,
				tenants: action.tenants_list,
				current: action.current,
			}

		case types.DROPDOWN_MENU_PLUGINS:
			return {
				...state,
				dropdownMenuPlugins: action.dropdownMenuPlugins,
			}

		default:
			return state
	}
}
