// src/data/termsContent.ts
// Source of truth: docs/NEARBY_Platform_Terms_and_Conditions_Launch_Version.pdf
// (NEARBY — Platform Terms & Conditions, launch version). Rendered in-app by
// TermsScreen so the register flow and Settings link to the real document
// instead of a dead alert.

export const TERMS_EFFECTIVE_NOTE =
  'These Terms govern your use of NEARBY. By creating an account or using the Platform you agree to them.';

export interface TermsSection {
  heading: string;
  paragraphs: string[];
}

export const TERMS_INTRO = 'IMPORTANT NOTICE';

export const TERMS_INTRO_TEXT =
  'By creating an account, clicking "I Agree," accepting a booking, requesting a service, listing a service, or otherwise using NEARBY, you confirm that you have read, understood and agreed to these Terms and Conditions. If you do not agree, you must not create an account or use the Platform.';

export const TERMS_SECTIONS: TermsSection[] = [
  {
    heading: '1. Definitions',
    paragraphs: [
      '"NEARBY," "we," "us," or "our" means the NEARBY platform and SoftTech App Innovations Ventures, including authorised representatives, employees, administrators, affiliates and permitted successors. "Platform" means the NEARBY application, website, software, backend systems, communication systems and related digital services. "User" means any person who accesses, registers for, or uses NEARBY. "Client" means a User seeking or receiving a service. "Service Provider" or "Provider" means a User offering services through NEARBY. "Booking" means a service request initiated by a Client and accepted, rejected, cancelled or otherwise processed through NEARBY. "KYC" means identity-verification procedures conducted by NEARBY or its authorised partners.',
    ],
  },
  {
    heading: '2. About NEARBY',
    paragraphs: [
      'NEARBY is a digital service marketplace initially launching in Nigeria, with an intended focus on expansion across African countries. It connects people seeking services with people or businesses offering services. The Platform may provide registration, Provider profiles, service listings, search, booking, identity verification, notifications, payment tracking, reviews, complaints and dispute-management tools. Unless expressly stated otherwise, NEARBY is a technology marketplace facilitator and is not itself the Provider of services listed by independent Providers.',
    ],
  },
  {
    heading: '3. Eligibility and Age Requirement',
    paragraphs: [
      'For the initial launch, NEARBY requires Users to be at least 18 years old. Users must have the legal capacity required to enter into applicable transactions and must not misrepresent their age or identity. Where local law in another country imposes a higher or different requirement, that local requirement will apply.',
    ],
  },
  {
    heading: '4. Account Registration and Security',
    paragraphs: [
      'Users must provide truthful, accurate and current information. NEARBY may request identification, telephone, email, location, profile, payment, qualification or other information reasonably necessary to operate the Platform. Users are responsible for protecting their credentials and must not impersonate another person, share credentials improperly, or access another account. Suspected unauthorised access must be reported promptly.',
    ],
  },
  {
    heading: '5. Service Provider Responsibilities',
    paragraphs: [
      'Providers must accurately describe services, hold any legally required licence or qualification, provide truthful information, honour accepted bookings, communicate honestly, maintain reasonable professional standards, respect Client property and privacy, comply with health and safety requirements, and obey applicable laws. Verification by NEARBY does not guarantee a Provider\'s future conduct, skill or suitability unless NEARBY expressly states otherwise.',
    ],
  },
  {
    heading: '6. Client Responsibilities',
    paragraphs: [
      'Clients must accurately describe their requirements and location, treat Providers respectfully, provide reasonable access where necessary, pay agreed charges, avoid unlawful requests, communicate material changes promptly, and comply with these Terms.',
    ],
  },
  {
    heading: '7. Bookings',
    paragraphs: [
      'A Booking request is not necessarily an acceptance by a Provider. A Booking becomes confirmed when NEARBY records acceptance or otherwise identifies it as confirmed. Booking statuses may include Pending, Accepted, In Progress, Completed, Cancelled and Disputed.',
    ],
  },
  {
    heading: '8. Client–Provider Relationship',
    paragraphs: [
      'Unless expressly stated otherwise, the agreement for the actual Service is between the Client and Provider. NEARBY facilitates the digital connection and may facilitate payment, verification, communication and dispute processes. Nothing in these Terms creates employment, agency, partnership or joint-venture status between NEARBY and an independent Provider unless separately agreed in writing.',
    ],
  },
  {
    heading: '9. KYC and Identity Verification',
    paragraphs: [
      'NEARBY may require Users, particularly Providers, to complete identity verification using government identification, photographs, document checks, telephone or email verification, address information, business information, qualifications or other lawful methods. Verification information may be processed by NEARBY or authorised service providers in accordance with applicable data-protection law and the Privacy Policy. Verification is not a guarantee of a User\'s character or future conduct.',
    ],
  },
  {
    heading: '10. Payments, Wallet and Transactions',
    paragraphs: [
      'Where payment functionality is available, Users must use authorised payment methods. NEARBY may facilitate service payments, transaction records, balances, payouts, refunds, fees and commissions. NEARBY may use licensed payment processors or other authorised providers. NEARBY does not represent itself as a bank or regulated financial institution unless legally authorised to provide the relevant service. Transactions may be delayed, restricted or reviewed for fraud prevention, KYC, security, legal compliance or dispute resolution.',
    ],
  },
  {
    heading: '11. Fees and Commissions',
    paragraphs: [
      'NEARBY may charge disclosed Platform fees, booking fees, commissions, withdrawal fees or other charges. Applicable charges should be disclosed before completion of a transaction where reasonably practicable. Taxes and government charges remain the responsibility of the party legally required to pay them.',
    ],
  },
  {
    heading: '12. Cancellations and Refunds',
    paragraphs: [
      'Bookings may be cancelled according to the applicable cancellation rules. Consequences may depend on who cancelled, timing, whether work began, expenses incurred and applicable Booking terms. Refunds may be available for qualifying cancellations, errors, unauthorised transactions, failure to provide an accepted service, or where required by law. Mandatory consumer rights are not excluded.',
    ],
  },
  {
    heading: '13. Disputes',
    paragraphs: [
      'Users should first attempt to resolve ordinary service disputes respectfully. Where a dispute is submitted to NEARBY, it may review Booking records, messages, payment records, photographs, receipts and other relevant evidence, communicate with the parties, temporarily restrict transactions, facilitate resolution, or take an administrative decision under Platform policies. Internal procedures do not remove rights available under applicable law.',
    ],
  },
  {
    heading: '14. Safety and Prohibited Activities',
    paragraphs: [
      'Users must not threaten, harass, exploit, traffic, defraud, impersonate, discriminate unlawfully, facilitate criminal activity, request dangerous unlawful services, upload unlawful content, manipulate reviews or bookings, circumvent Platform fees deceptively, introduce malware, attack Platform systems, scrape data without permission, or publish another person\'s private information without lawful authority. NEARBY may immediately restrict accounts where reasonably necessary for safety, security or legal compliance.',
    ],
  },
  {
    heading: '15. Reviews and Ratings',
    paragraphs: [
      'Reviews must reflect genuine experience and be honest, relevant and respectful. Users must not buy fake reviews, threaten others for ratings, create multiple accounts to manipulate ratings, or review transactions that did not occur. NEARBY may remove or investigate content that violates its policies or applicable law.',
    ],
  },
  {
    heading: '16. User Content and Intellectual Property',
    paragraphs: [
      'Users retain ownership of Content they lawfully own. By submitting Content, Users grant NEARBY a non-exclusive, worldwide, royalty-free licence to host, store, reproduce, display, transmit and process that Content as reasonably necessary to operate and improve the Platform. NEARBY retains ownership or licensed rights in its name, logo, software, interface, databases, designs, trademarks and other Platform materials. Users must not copy, reverse-engineer, distribute or commercially exploit NEARBY intellectual property without permission.',
    ],
  },
  {
    heading: '17. Privacy and Personal Data',
    paragraphs: [
      'NEARBY may process personal information necessary to provide its services, including identity, contact, location, verification, transaction and Platform-activity information. Processing will be governed by applicable data-protection law and NEARBY\'s Privacy Policy. Users may have statutory rights concerning their data, subject to legal limitations. NEARBY may use authorised processors and make lawful disclosures to regulators, courts, law enforcement, payment providers and professional advisers where appropriate.',
    ],
  },
  {
    heading: '18. Third-Party Services',
    paragraphs: [
      'NEARBY may integrate payment processors, identity-verification providers, mapping services, cloud infrastructure, communication services, analytics and other technology providers. Third-party services may have their own terms and privacy policies. NEARBY is not responsible for matters exclusively controlled by a third party, except where liability cannot lawfully be excluded.',
    ],
  },
  {
    heading: '19. Platform Availability',
    paragraphs: [
      'NEARBY aims to provide a reliable Platform but does not guarantee uninterrupted, error-free or completely secure operation. Maintenance, updates, technical failures, cybersecurity incidents, network problems, third-party failures, government actions or other circumstances beyond reasonable control may affect availability.',
    ],
  },
  {
    heading: '20. Disclaimer and Limitation of Liability',
    paragraphs: [
      'To the maximum extent permitted by applicable law, NEARBY is not responsible for indirect, incidental, special or consequential losses arising from independent dealings between Users, including a Provider\'s conduct, a Client\'s conduct or failure of a User to perform a service. Nothing in these Terms excludes liability that cannot legally be excluded, including mandatory consumer, privacy or other statutory protections.',
    ],
  },
  {
    heading: '21. User Indemnity',
    paragraphs: [
      'To the extent permitted by law, a User may be required to compensate NEARBY for reasonable losses, liabilities, claims, costs or expenses arising from the User\'s breach of these Terms, fraud, unlawful conduct, misuse of the Platform, intellectual-property infringement or false information. This does not apply to the extent prohibited by law or caused by NEARBY\'s own unlawful conduct.',
    ],
  },
  {
    heading: '22. Suspension and Termination',
    paragraphs: [
      'NEARBY may suspend, restrict or terminate accounts for fraud, false identity information, KYC failure, serious safety concerns, abuse, harassment, unlawful activity, payment fraud, security threats, manipulation, repeated serious Booking violations or material breaches. Immediate action may be taken where necessary to protect Users, the Platform, property, personal data or legal interests.',
    ],
  },
  {
    heading: '23. Account Closure',
    paragraphs: [
      'Users may request account closure subject to outstanding transactions, disputes, investigations, legal obligations, record-retention requirements and other lawful reasons. Closing an account does not automatically extinguish obligations incurred before closure.',
    ],
  },
  {
    heading: '24. Governing Law and Dispute Resolution',
    paragraphs: [
      'These Terms are governed by the laws of the Federal Republic of Nigeria, subject to mandatory laws applicable to a User or transaction that cannot legally be excluded. Users are encouraged to use NEARBY\'s internal complaint process where appropriate. Unresolved disputes may proceed through lawful mediation, arbitration where validly agreed and enforceable, court proceedings or competent regulatory channels. Nothing prevents a User from exercising a mandatory statutory right or making a lawful complaint to a competent regulator.',
    ],
  },
  {
    heading: '25. Changes to These Terms',
    paragraphs: [
      'NEARBY may update these Terms for Platform, business, security or legal reasons. Material changes should be communicated through the Platform or another appropriate channel where reasonably practicable. The updated version will state its effective date.',
    ],
  },
  {
    heading: '26. Electronic Acceptance',
    paragraphs: [
      'By selecting "I Agree," creating an account, accepting a Booking, requesting a service, listing a service, or otherwise taking an action indicating acceptance, a User acknowledges acceptance of these Terms to the extent permitted by law. NEARBY may retain electronic records of acceptance, including timestamps and relevant authentication or transaction records.',
    ],
  },
  {
    heading: '27. Severability, No Waiver and Assignment',
    paragraphs: [
      'If any provision is invalid or unenforceable, the remaining provisions remain effective to the fullest extent permitted by law. Failure to enforce a provision is not a permanent waiver. Users may not assign their rights or obligations without consent except where permitted by law. NEARBY may assign rights and obligations in connection with a lawful restructuring, merger, acquisition or similar transaction, subject to applicable law.',
    ],
  },
  {
    heading: '28. Entire Agreement',
    paragraphs: [
      'These Terms, together with NEARBY\'s Privacy Policy, Booking terms, refund policy, safety rules, dispute policy, payment terms and other policies expressly incorporated into the Platform, form the agreement governing Platform use, subject to separate written agreements and mandatory law.',
    ],
  },
  {
    heading: '29. NEARBY',
    paragraphs: ['FIND IT. BOOK IT. NEARBY.'],
  },
];
