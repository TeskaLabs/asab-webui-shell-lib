import React, { useState, useMemo, Suspense, useEffect } from 'react';
import { useAppSelector } from 'asab_webui_components';
import { useTranslation } from 'react-i18next';

import {
	Dropdown,
	DropdownItem,
	DropdownMenu,
	DropdownToggle,
	Input,
} from 'reactstrap';

import './TenantDropdown.scss';

export default function TenantDropdown({ app }) {
	const { t } = useTranslation();
	const [isOpen, setIsOpen] = useState(false);
	const [searchInput, setSearchInput] = useState('');
	const current = useAppSelector(state => state?.tenant?.current);
	const tenants = useAppSelector(state => state?.tenant?.tenants);
	const dropdownExtensions = useAppSelector(state => state?.tenant?.dropdownExtensions) ?? [];

	const hasSearch = tenants?.length >= 10; // Display search input if there is >= 10 tenants

	const menuExtensions = dropdownExtensions.filter((Component) => Component.showsInMenu?.(app));

	const hasExtensionMenu = menuExtensions.length > 0;
	const isInteractive = (tenants?.length > 0) || hasExtensionMenu;

	useEffect(() => {
		if (!isOpen) {
			return;
		}

		app.Services?.TenantService?.requestTenantsList();
	}, [isOpen]);

	const toggle = () => {
		setIsOpen(prev => !prev);
		hasSearch && setSearchInput('');
	};

	const filteredTenants = useMemo(() => {
		if (!hasSearch || !searchInput) return tenants;

		const inputLower = searchInput.toLowerCase();
		return tenants.filter(tenant => String(tenant).toLowerCase().includes(inputLower));
	}, [tenants, searchInput, hasSearch]);

	if (!isInteractive) {
		return (
			<div className="tenant-dropdown nav-link" title={t('General|Tenant')}>
				<i className="bi bi-house-lock pe-2"></i>
				<TenantLabel tenant={current}/>
			</div>
		);
	}

	return (
		<Dropdown className="tenant-dropdown" isOpen={isOpen} toggle={toggle} direction="down" title={t('General|Tenant')}>
			<DropdownToggle nav caret>
				<i className="bi bi-house-lock pe-2"></i>
				<TenantLabel tenant={current}/>
			</DropdownToggle>
			{isOpen && (
				<DropdownMenu className={`shadow ${hasSearch ? ' pt-0' : ''} tenant-dropdown-menu`}>
				{tenants?.length > 0 && (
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
							{filteredTenants.map((tenant, i) => (
								<DropdownItem key={i} tag="a" href={'?tenant='+tenant+'#/'}>
									<TenantLabel tenant={tenant}/>
								</DropdownItem>
							))}
						</div>
					</>
				)}
					{hasExtensionMenu && (
						<div className={`tenant-dropdown-additional${tenants?.length > 0 ? ' pt-2 mt-1 border-top' : ''}`}>
							{menuExtensions.map((Component, i) => (
								<Suspense key={i} fallback={null}>
									{React.createElement(Component, { app })}
								</Suspense>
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
