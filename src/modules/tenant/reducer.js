// Actions
import {types} from './actions';
	

const initialState = {
	tenants: [],
	current: null,
	dropdownExtensions: [],
}

export default function reducer(state = initialState, action) {
	switch (action.type) {

		case types.TENANTS_CHANGED:
			return {
				...state,
				tenants: action.tenants_list,
				current: action.current
			};

		case types.TENANT_DROPDOWN_EXT_CHANGED:
			return {
				...state,
				dropdownExtensions: action.dropdownExtensions,
			}

		default:
			return state
	}
}
