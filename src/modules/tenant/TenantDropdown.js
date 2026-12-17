import React, { useState, useMemo, useEffect } from 'react';
import { useAppSelector, usePubSub } from 'asab_webui_components';
import { useTranslation } from 'react-i18next';

import {
	Dropdown,
	DropdownItem,
	DropdownMenu,
	DropdownToggle,
	Input,
} from 'reactstrap';

import './TenantDropdown.scss';

export default function TenantDropdown() {
	const { t } = useTranslation();
	const { publish, subscribe } = usePubSub();
	const [isOpen, setIsOpen] = useState(false);
	const [searchInput, setSearchInput] = useState('');
	const [dropdownExtensions, setDropdownExtensions] = useState([]);
	const current = useAppSelector(state => state?.tenant?.current);
	const authTenants = useAppSelector(state => state?.tenant?.tenants) ?? [];
	const [trexTenants, setTrexTenants] = useState([]);

	// Display list = deduped union of state.tenant.tenants (auth) and Trex pub/sub tenant IDs, sorted for UI.
	const displayTenants = useMemo(() => (
		[...new Set([...authTenants, ...trexTenants])].sort((a, b) => a.localeCompare(b))
	), [authTenants, trexTenants]);

	const hasSearch = displayTenants?.length >= 10; // Display search input if there is >= 10 tenants

	// Subscribe to dropdown menu extensions (e.g. Trex tenant creation dropdown item)
	useEffect(function subscribeDropdownExtensions() {
		const subscription = subscribe('TenantDropdown.dropdownExtensions.register!', ({ component } = {}) => {
			if (typeof component === 'function') {
				setDropdownExtensions([component]);
			}
		});
		return subscription;
	}, []);

	// Subscribe to Trex tenants loaded event to update the list of Trex tenants.
	useEffect(function subscribeTrexTenantsLoaded() {
		const subscription = subscribe('Trex.tenants.loaded!', ({ tenants } = {}) => {
			if (Array.isArray(tenants)) {
				setTrexTenants(tenants);
			}
		});
		return subscription;
	}, []);

	// Ask for dropdown menu extensions on mount.
	useEffect(function requestDropdownExtensions() {
		publish('TenantDropdown.dropdownExtensions.request!');
	}, []);

	// Ask Trex for tenant IDs when the menu opens.
	useEffect(function requestTrexTenants() {
		if (!isOpen) {
			return;
		}

		publish('Trex.tenants.request!');
	}, [isOpen]);

	const toggle = () => {
		setIsOpen(prev => !prev);
		hasSearch && setSearchInput('');
	};

	const filteredTenants = useMemo(() => {
		if (!hasSearch || !searchInput) return displayTenants;

		const inputLower = searchInput.toLowerCase();
		return displayTenants.filter(tenant => String(tenant).toLowerCase().includes(inputLower));
	}, [displayTenants, searchInput, hasSearch]);

	const hasNoSearchResults = hasSearch
		&& searchInput.trim() !== ''
		&& (filteredTenants?.length ?? 0) === 0;

	return (
		<Dropdown className="tenant-dropdown" isOpen={isOpen} toggle={toggle} direction="down" title={t('General|Tenant')}>
			<DropdownToggle nav caret>
				<i className="bi bi-house-lock pe-2"></i>
				<TenantLabel tenant={current}/>
			</DropdownToggle>
			{isOpen && (
				<DropdownMenu className={`shadow ${hasSearch ? ' pt-0' : ''} tenant-dropdown-menu`}>
					{displayTenants?.length > 0 && (
						<>
							<DropdownItem header>{t('General|Tenants')}</DropdownItem>
							{hasSearch
								&& <Input
									value={searchInput}
									className='px-3'
									onChange={(e) => setSearchInput(e.target.value)}
									type="text"
									placeholder={t('General|Search')}
								/>}
							<div className='tenant-dropdown-scroll'>
								{hasNoSearchResults
									? (
										<DropdownItem disabled>
											{t('General|No items')}
										</DropdownItem>
									)
									: filteredTenants?.map((tenant) => (
										<DropdownItem key={tenant} tag="a" href={'?tenant='+tenant+'#/'}>
											<TenantLabel tenant={tenant}/>
										</DropdownItem>
									))}
							</div>
						</>
					)}
					{dropdownExtensions.length > 0 && (
						<div className={`tenant-dropdown-additional${displayTenants?.length > 0 ? ' pt-2 mt-1 border-top' : ''}`}>
							{dropdownExtensions.map((Component, i) => (
								<Component key={i} />
							))}
						</div>
					)}
				</DropdownMenu>
			)}
		</Dropdown>
	);
}


function TenantLabel({tenant}) {
	return (
		<span>{tenant}</span>
	);
}
