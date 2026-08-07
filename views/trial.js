import { supabase } from '../lib/supabase.js';
const container = document.getElementById('container');

const innerContainer = document.getElementById('innerContainer');

const select = document.createElement('select');

innerContainer.appendChild(select);
const citySelect = document.getElementById('Select'); // grab the existing one

citySelect.addEventListener('change', (e)=> {
    e.preventDefault();

    const selectedCity = citySelect.value
    console.log(selectedCity)
    const zones = {
                Lagos:  [
                        "Surulere",
                        "lekki Phase",
                        "Magodo",
                        "Bariga"
                    ],
                Ibadan: [
                        "Agodi",
                        "Ojoo",
                        "Bodija",
                        "Agbowo"
                    ]

            };

    const matchingZones = zones[selected];
    console.log(matchingZones);

    matchingZones.forEach((zone) => {
        const option = document.createElement('option');
        option.value = zone;
        option.textContent = zone;
        select.appendChild(option);
    });  
});

window.testSignup = async function() {
  const { data, error } = await supabase.auth.signUp({
    email: `new${Date.now()}@example.com`,
    password: 'testpassword123',
    options: {
        data: {
        role: 'customer',
        first_name: "Opeyemi",
        last_name: "AyeOla",
        phone: "+234911033953",
        city: "Lagos"
      }
    }
  });
  console.log('data:', data);
  console.log('error:', error);
};



window.testMerchantSignup = async function() {
  const { data, error } = await supabase.auth.signUp({
    email: `merchant${Date.now()}@example.com`,
    password: 'testpassword123',
    options: {
      data: {
        role: 'merchant',
        first_name: "Tunde",
        last_name: "Balogun",
        phone: "+2348012345678",
        city: "Ibadan"
      }
    }
  });
  console.log('data:', data);
  console.log('error:', error);

  if (data?.user) {
    const { error: detailsError } = await supabase.from('merchant_details').insert({
      profile_id: data.user.id,
      business_name: "Balogun Fashion House",
      business_type: "Fashion & Clothing",
      business_address: "15 Balogun Street, Lagos Island",
      cac_number: null
    });
    console.log('merchant details error:', detailsError);
  }
};

window.testPickmanSignup = async function() {
    const { data, error} = await supabase.auth.signUp({
        email: `Pickman${Date.now()}@gmail.com`,
        password: "testPassword123",
        options: {
            data: {
                role: "pickman",
                first_name: "Abimbola",
                last_name: "OlorunDara",
                phone: "+2349110339553",
                city: "Ibadan"
            }
        }
    });
    console.log('data:', data);
    console.log('error:', error);


    if(data?.user) {
        const { error: detailsError } = await supabase.from("pickman_details").insert({
            profile_id: data.user.id,
            operating_zone_id: "03174393-2f94-4451-88c1-812c0135b75b",
            vehicle_type: "motorcycle", 
            vehicle_model: "Honda CB125",
            plate_number: "ABC-123-DE",
            nin: "12345678901",
            guarantor_full_name: 'Mrs Ajagbe',
            guarantor_phone: '+2349130374568',
            guarantor_relationship: 'In law',
            guarantor_address: 'Okiki Street, Iyanapaja AdeOJO'
        });
        console.log('pickman details error:', detailsError);

    }
}


window.testPickmanSignup = async function() {
    const { data, error} = await supabase.auth.signUp({
        email: `Pickman2${Date.now()}@gmail.com`,
        password: "testPassword123",
        options: {
            data: {
                role: "pickman",
                first_name: "Abimbola",
                last_name: "OlorunDara",
                phone: "+2349110339554",
                city: "Ibadan"
            }
        }
    });
    console.log('data:', data);
    console.log('error:', error);


    if(data?.user) {
        const { error: detailsError } = await supabase.from("pickman_details").insert({
            profile_id: data.user.id,
            operating_zone_id: "03174393-2f94-4451-88c1-812c0135b75b",
            vehicle_type: "motorcycle", 
            vehicle_model: "Honda CB125",
            plate_number: "ABC-126-DE",
            nin: "12345658901",
            guarantor_full_name: 'Mrs Ajagbe',
            guarantor_phone: '+2349130374568',
            guarantor_relationship: 'In law',
            guarantor_address: 'Okiki Street, Iyanapaja AdeOJO'
        });
        console.log('pickman details error:', detailsError);

    }
}

window.testPickmanLogin = async function() {
  const { data, error } = await supabase.auth.signInWithPassword({
     email: 'merchant1786004507372@example.com',
    password: 'testpassword123'
  });
  console.log('login data:', data);
  console.log('login error:', error);

  if (data?.session) {
    // Now that we're logged in as this pickman, test what they can actually see
    const { data: profiles, error: selectError } = await supabase.from('profiles').select('*');
    console.log('profiles visible to this pickman:', profiles);
    console.log('select error:', selectError);
  }
};



window.testFreshPickman = async function() {
  const { data, error } = await supabase.auth.signUp({
    email: 'freshpickman1@gmail.com',
    password: 'MyTestPass123',
    options: {
      data: {
        role: 'pickman',
        first_name: "Fresh",
        last_name: "Test",
        phone: "+2348022223333",
        city: "Ibadan"
      }
    }
  });
  console.log('signup data:', data);
  console.log('signup error:', error);
};